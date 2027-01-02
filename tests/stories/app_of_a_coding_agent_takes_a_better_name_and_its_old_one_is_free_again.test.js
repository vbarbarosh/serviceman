const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const util = require('util');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const execFile = util.promisify(child_process.execFile);

// The runs, a line each: kept in data/, which the app makes itself
function app_of(title)
{
    return `#!/usr/bin/env node
const fs = require('fs');
const http = require('http');
fs.mkdirSync('data', {recursive: true});
http.createServer(function (req, res) {
    if (req.url === '/run') {
        fs.appendFileSync('data/runs.txt', '5 km\\n');
    }
    res.end(${JSON.stringify(`${title}: `)} + (fs.existsSync('data/runs.txt') ? fs.readFileSync('data/runs.txt', 'utf8') : 'no runs yet'));
}).listen(Number(process.env.PORT), '0.0.0.0');
`;
}

// See app_of_a_coding_agent_takes_a_better_name_and_its_old_one_is_free_again.md.
describe('App of a coding agent takes a better name and its old one is free again | stories', function () {

    it('opens at its new link with its data, leaves the old name free on the remote, and takes its next version under the new one', async function (t) {
        const remote_token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: remote_token}],
            services: [],
        });
        rig.machine_start({token: remote_token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        assert.strictEqual((await zip_sent(rig, fetch_host.OWNER_TOKEN, 'diary', app_of('Diary'))).status, 201, 'an app of his own');
        const {token} = (await rig.call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['apps', 'app_folders'], apps_own: true})).body;
        assert.strictEqual((await zip_sent(rig, token, 'test1', app_of('First try'))).status, 201);
        await rig.visit('test1.localhost', '/run');

        // A name that is taken: refused, and the app goes on as it was
        const taken = await renamed(rig, token, 'test1', {name: 'diary'});
        assert.deepStrictEqual([taken.status, taken.body.error], [409, 'Name diary is taken']);
        assert.strictEqual((await rig.visit('test1.localhost', '/')).body, 'First try: 5 km\n');

        // The better one: its link opens the app with what was written down in it
        const done = await renamed(rig, token, 'test1', {name: 'runs', title: 'My runs'});
        assert.deepStrictEqual([done.status, done.body.name, done.body.address, done.body.service.title], [200, 'runs', `http://runs.localhost:${rig.port}/`, 'My runs'], JSON.stringify(done.body));
        assert.strictEqual((await rig.visit('runs.localhost', '/')).body, 'First try: 5 km\n');
        assert.strictEqual((await rig.visit('test1.localhost', '/')).status, 404);

        // The next try has the old name at once, and nothing of the app that had it
        const second = await zip_sent(rig, token, 'test1', app_of('Second try'));
        assert.deepStrictEqual([second.status, second.body.made], [201, true], JSON.stringify(second.body));
        assert.strictEqual((await rig.visit('test1.localhost', '/')).body, 'Second try: no runs yet');

        // And his app gets its next version by the line the agent knows
        const next = await zip_sent(rig, token, 'runs', app_of('Runs'));
        assert.deepStrictEqual([next.status, next.body.made, next.body.service.title], [200, false, 'My runs'], JSON.stringify(next.body));
        assert.strictEqual((await rig.visit('runs.localhost', '/')).body, 'Runs: 5 km\n');
    });

});

// The agent's line for a zip: curl -T <name>.zip, with the remote and the image in the address
async function zip_sent(rig, token, name, program)
{
    const file = path.join(rig.dir, `${name}.zip`);
    fs.writeFileSync(file, zip_bytes([{name: 'bin/run', bytes: Buffer.from(program), mode: 0o755}]));
    return await line_sent(rig, token, `/api/v1/apps/${name}/folder?remote=vps1&image=node:26-alpine`, ['-T', file]);
}

// The agent's line for a name: curl -X PATCH -d '{"name": "runs"}'
async function renamed(rig, token, name, body)
{
    return await line_sent(rig, token, `/api/v1/apps/${name}`, ['-X', 'PATCH', '-d', JSON.stringify(body)]);
}

async function line_sent(rig, token, address, args)
{
    const {stdout} = await execFile('curl', ['--silent', '--write-out', '\n%{http_code}', '-H', `Authorization: Bearer ${token}`].concat(args, [`http://127.0.0.1:${rig.control_port}${address}`]));
    const at = stdout.lastIndexOf('\n');
    return {status: Number(stdout.slice(at + 1)), body: JSON.parse(stdout.slice(0, at))};
}
