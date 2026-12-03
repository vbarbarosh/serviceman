const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const DOCKER_BIN = path.join(__dirname, '..', 'bin', 'docker');

// The shop's folder as Kira keeps it
const COMPOSE = `services:
  web:
    image: demo/shop:1
    ports:
      - "127.0.0.1::8080"
    env_file: env
`;
const ENV = 'TZ=UTC\n# the shop\'s own\n';

// MySQL on vps1, brought up from Databases, its database shop made with a user of its own
const PASSWORD = 'p'.repeat(24);
const SERVER = {name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1', root: 'r'.repeat(32), users: {shop: {user: 'shop', password: PASSWORD}}, phase: 'up', said: '', error: null, port: 41337};
const URL = `mysql://shop:${PASSWORD}@serviceman-db-mysql-1:3306/shop`;

// See docker_folder_takes_a_picked_database_into_its_env.md.
describe('Docker folder takes a picked database into its env | stories', function () {

    it('writes the database into env and compose.override.yaml, runs docker compose up -d, and takes it away again', async function (t) {
        const {rig, folder} = await shop_open(t);
        const commands_before = docker_state().commands.length;

        await databases_pick(rig, [{server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}]);
        await rig.until(() => env_given().DATABASE_URL === URL, 'the shop is made with its database');
        await rig.until(async () => (await status_of(rig, 'shop')).phase === 'running', 'the shop runs');
        assert.strictEqual(read(folder, 'env'), `${ENV}# serviceman: the databases picked in its Data tab, written at every start\nDATABASE_URL="${URL}"\n# serviceman: end\n`, 'her lines as they were, the block under them');
        assert.strictEqual(read(folder, 'compose.override.yaml'), '# Written by serviceman at every start, for the databases picked in its Data tab\nservices:\n  "web":\n    env_file: env\n    networks:\n      - default\n      - serviceman-databases\nnetworks:\n  serviceman-databases:\n    external: true\n');
        assert.strictEqual(read(folder, 'compose.yaml'), COMPOSE, 'her compose.yaml is as it was');
        assert.deepStrictEqual(container().given.networks, ['default', 'serviceman-databases']);
        const commands = docker_state().commands.slice(commands_before);
        const stop_at = commands.indexOf(`compose --project-directory ${folder} stop --timeout 10`);
        const config_at = commands.indexOf(`compose --project-directory ${folder} config --format json`);
        assert.ok((stop_at >= 0) && (config_at > stop_at), 'the running shop is stopped, and compose is asked which service publishes 8080');
        assert.ok(commands.indexOf(`compose --project-directory ${folder} up -d`, config_at) > config_at, 'docker compose up -d makes it from the files written');
        assert.strictEqual((await rig.visit('shop.localhost', '/')).status, 200);

        // Typed by Kira in the folder, the line makes nothing new: the files are the whole of it
        const host_port = container().host_port;
        child_process.execFileSync(DOCKER_BIN, ['compose', '--project-directory', folder, 'up', '-d'], {stdio: 'ignore'});
        assert.strictEqual(container().host_port, host_port);

        await databases_pick(rig, []);
        await rig.until(() => (container() !== undefined) && (env_given().DATABASE_URL === undefined), 'the shop is made without it');
        assert.strictEqual(read(folder, 'env'), ENV, 'the block goes, her lines stay');
        assert.strictEqual(fs.existsSync(path.join(folder, 'compose.override.yaml')), false, 'serviceman\'s override goes with it');
    });

    it('refuses a database for a folder with a compose.override.yaml of its own, and keeps nothing', async function (t) {
        const {rig, folder} = await shop_open(t);
        const own = 'services:\n  web:\n    volumes:\n      - ./uploads:/uploads\n';
        const refusal = `${folder} on vps1 has a compose.override.yaml of its own: serviceman writes a picked database into one of that name and does not write over yours. Move what it holds into compose.yaml, then pick again.`;
        fs.writeFileSync(path.join(folder, 'compose.override.yaml'), own);
        const answer = await databases_pick(rig, [{server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}]);
        assert.strictEqual(answer.status, 409);
        assert.strictEqual(answer.body.error, refusal);
        assert.strictEqual(entry_of(await rig.call('GET', '/api/v1/config'), 'shop').databases, undefined, 'nothing kept');
        assert.strictEqual(read(folder, 'compose.override.yaml'), own);
        assert.strictEqual(read(folder, 'env'), ENV);

        // Picked before her own file came, the database stops the next start with the same words
        fs.rmSync(path.join(folder, 'compose.override.yaml'));
        assert.strictEqual((await databases_pick(rig, [{server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}])).status, 200);
        await rig.until(() => env_given().DATABASE_URL === URL, 'the shop is made with its database');
        await rig.until(async () => (await status_of(rig, 'shop')).phase === 'running', 'the shop runs');
        assert.strictEqual((await rig.call('POST', '/api/v1/services/shop/stop')).status, 202);
        await rig.until(async () => (await status_of(rig, 'shop')).phase === 'stopped', 'the shop is stopped');
        fs.writeFileSync(path.join(folder, 'compose.override.yaml'), own);
        assert.strictEqual((await rig.call('POST', '/api/v1/services/shop/start')).status, 202);
        await rig.until(async () => (await status_of(rig, 'shop')).error === refusal, 'the start says why it stopped');
        assert.strictEqual(read(folder, 'compose.override.yaml'), own, 'hers, not written over');
    });

});

// Kira's shop as a folder on vps1, opened once, and MySQL up on vps1
async function shop_open(t)
{
    const token = crypto.randomBytes(16).toString('hex');
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token}],
        services: [],
    });
    fs.writeFileSync(path.join(rig.dir, 'state', 'databases.json'), JSON.stringify({servers: [SERVER]}), {mode: 0o600});
    const machine = rig.machine_start({token});
    await rig.until(async () => (await status_of(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');
    const folder = path.join(machine.dir, 'services', 'shop');
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, 'compose.yaml'), COMPOSE);
    fs.writeFileSync(path.join(folder, 'env'), ENV);
    const added = await rig.call('POST', '/api/v1/services', {service: {name: 'shop', type: 'docker', remote: 'vps1', cwd: folder, publish: {host: 'shop.localhost', port: 8080}}});
    assert.strictEqual(added.status, 200, JSON.stringify(added.body));
    assert.strictEqual((await rig.visit('shop.localhost', '/')).status, 200);
    assert.strictEqual(read(folder, 'env'), ENV, 'nothing picked, nothing written');
    return {rig, folder};
}

// The shop's databases as its Data tab writes them: its entry as the config has it, the rows replaced
async function databases_pick(rig, rows)
{
    const entry = entry_of(await rig.call('GET', '/api/v1/config'), 'shop');
    const service = Object.assign({}, entry, {databases: rows});
    if (rows.length === 0) {
        delete service.databases;
    }
    return await rig.call('PUT', '/api/v1/services/shop', {service});
}

function entry_of(answer, name)
{
    return JSON.parse(answer.body.text).services.find(v => v.name === name);
}

// One service or machine as the page's Status reads it
async function status_of(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}

function read(folder, name)
{
    return fs.readFileSync(path.join(folder, name), 'utf8');
}

// The shop's container as the stand-in docker made it, undefined while it is made again
function container()
{
    return docker_state().containers['shop-web-1'];
}

// The variables compose gave the shop's container, none while it is made again
function env_given()
{
    const found = container();
    return ((found === undefined) || (found.given === undefined)) ? {} : found.given.env;
}

// The stand-in docker's containers by name and every command it was asked to run
function docker_state()
{
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8'));
}
