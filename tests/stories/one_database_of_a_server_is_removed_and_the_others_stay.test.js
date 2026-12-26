const assert = require('assert');
const crypto = require('crypto');
const fake_database_engine = require('../fake_database_engine');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// Both apps: they answer with the name of the database they were given
const APP_JS = `const http = require('http');
const name = new URL(process.env.DATABASE_URL).pathname.slice(1);
http.createServer((req, res) => res.end(name)).listen(Number(process.env.PORT), '127.0.0.1');
`;

// See one_database_of_a_server_is_removed_and_the_others_stay.md.
describe('One database of a server is removed and the others stay | stories', function () {

    it('takes the one database with its user, and the shop goes on with the other', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const socket = path.join(rig.dir, 'docker.sock');
        const docker = await fake_database_engine(socket);
        t.after(() => docker.close());
        rig.machine_start({token, env: {DOCKER_HOST: `unix://${socket}`}});
        await rig.until(async () => (await databases_of(rig)).machines[0].docker && (await databases_of(rig)).machines[0].online, 'vps1 dials in with its docker');

        assert.strictEqual((await rig.call('POST', '/api/v1/databases', {name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1'})).status, 202);
        await rig.until(async () => (await databases_of(rig)).servers[0].phase === 'up', 'the MySQL is up');
        for (const [app, database] of [['shop', 'shop'], ['demo', 'trial']]) {
            assert.strictEqual((await rig.call('POST', '/api/v1/databases/mysql-1/databases', {name: database})).status, 201);
            const folder = path.join(rig.dir, app);
            fs.mkdirSync(folder);
            fs.writeFileSync(path.join(folder, 'app.js'), APP_JS);
            const service = {name: app, type: 'shell', remote: 'vps1', command: 'exec node app.js', cwd: folder, publish: {host: `${app}.localhost`, port: await free_port()}, databases: [{server: 'mysql-1', database, env: 'DATABASE_URL'}]};
            assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
            assert.strictEqual((await rig.visit(`${app}.localhost`, '/')).body, database);
        }

        const removed = await rig.call('DELETE', '/api/v1/databases/mysql-1/databases/trial');
        assert.strictEqual(removed.status, 200, JSON.stringify(removed.body));
        const [server] = (await databases_of(rig)).servers;
        assert.deepStrictEqual([server.phase, server.databases.map(v => v.name)], ['up', ['shop']]);
        assert.deepStrictEqual([...docker.engine.containers.get('serviceman-db-mysql-1').databases], ['shop'], 'in the MySQL itself too');
        assert.strictEqual(fs.readFileSync(path.join(rig.dir, 'state', 'databases.json'), 'utf8').includes('trial'), false, 'its password is kept no more');

        // The shop, as it was and started again; the app that picked the one gone says so
        assert.strictEqual((await rig.visit('shop.localhost', '/')).body, 'shop');
        assert.strictEqual((await rig.call('POST', '/api/v1/services/shop/restart')).status, 202);
        await rig.until(async () => (await rig.visit('shop.localhost', '/')).body === 'shop', 'the shop answers again');
        assert.strictEqual((await rig.call('POST', '/api/v1/services/demo/restart')).status, 202);
        const said = 'demo picked trial on mysql-1, and mysql-1 has no database trial made by serviceman now: pick another in its Data tab';
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'demo').instances.some(v => v.error === said), 'the demo says what is gone');

        // The server whole is a removal of its own
        assert.strictEqual((await rig.call('DELETE', '/api/v1/databases/mysql-1')).status, 200);
        assert.deepStrictEqual([docker.engine.containers.size, docker.engine.volumes.size], [0, 0]);
    });
});

async function databases_of(rig)
{
    return (await rig.call('GET', '/api/v1/databases')).body;
}
