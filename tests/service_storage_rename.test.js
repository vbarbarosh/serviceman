const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const os = require('os');
const path = require('path');
const profile_from_db = require('../src/main/src/helpers/profile_from_db');
const programs_kill = require('./programs_kill');
const server_start = require('../src/main/src/helpers/server_start');
const service_phase = require('../src/main/src/helpers/service_phase');
const test = require('node:test');
const timers = require('timers/promises');

const AGENT = path.join(__dirname, '..', 'src', 'agent', 'index.js');
const TOKEN = '0123456789abcdef0123456789abcdef';

// Says what orders.txt of its folder holds, and writes one more line there as it stops
const SHOP = `
const fs = require('fs');
const file = process.env.FILES_DIR + '/orders.txt';
const said = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 'no orders yet');
require('http').createServer((req, res) => res.end(said())).listen(Number(process.argv[2]), '127.0.0.1');
process.on('SIGTERM', function () {
    fs.appendFileSync(file, 'closed\\n');
    process.exit(0);
});
`;

// What an app stores is in data/<its name> on its machine. Before, a rename left it there under
// the old name: the app came up under the new one with an empty folder, as if all it had was gone.
test('a renamed app comes up with what it stores: its folder on the machine takes the new name', async function (t) {
    const world = await world_start(t);
    const orders = path.join(world.agent_dir, 'data', 'shop', 'files', 'orders.txt');
    assert.strictEqual(await visit(world), 'no orders yet');
    fs.writeFileSync(orders, 'order 1041\n');
    assert.strictEqual(await visit(world), 'order 1041\n');

    const answer = await save(world, 'shop', 'store', {});
    assert.strictEqual(answer.status, 200, answer.body);
    assert.strictEqual(await visit(world), 'order 1041\nclosed\n', 'what it wrote as it stopped too');
    assert.deepStrictEqual(fs.readdirSync(path.join(world.agent_dir, 'data')), ['store'], 'nothing is left under the old name');
    assert.strictEqual(world.lines.some(v => /\[service_storage_renamed\] service=shop name=store remote=laptop/.test(v)), true, world.lines.join('\n'));

    // One that is always up goes on running under its new name, with no visitor to start it
    assert.strictEqual((await save(world, 'store', 'store', {policy: {start: 'always'}})).status, 200);
    await wait_until(() => service_phase(world.app.service_by_name.store) === 'running');
    assert.strictEqual((await save(world, 'store', 'mall', {policy: {start: 'always'}})).status, 200);
    await wait_until(() => service_phase(world.app.service_by_name.mall) === 'running');
    assert.strictEqual(await visit(world), 'order 1041\nclosed\nclosed\n', 'a save alone stops nothing, the rename once');
});

// Storage a container is given by its path alone is kept the same way, and goes the same way,
// whether it ran or not
test('the storage of a renamed container takes the new name, and one never started has nothing to take', async function (t) {
    const world = await world_start(t);
    const box = {name: 'box', type: 'docker', remote: 'laptop', image: 'demo/box', publish: {host: 'box.test', port: 80}, volumes: [':/var/lib/box']};
    assert.strictEqual((await control(world, 'POST', '/api/v1/services', {service: box})).status, 200);
    assert.strictEqual((await control(world, 'PUT', '/api/v1/services/box', {service: Object.assign({}, box, {name: 'crate'})})).status, 200);
    assert.strictEqual(fs.existsSync(path.join(world.agent_dir, 'data')), false);

    fs.mkdirSync(path.join(world.agent_dir, 'data', 'crate', 'var-lib-box'), {recursive: true});
    fs.writeFileSync(path.join(world.agent_dir, 'data', 'crate', 'var-lib-box', 'box.db'), 'rows');
    assert.strictEqual((await control(world, 'PUT', '/api/v1/services/crate', {service: Object.assign({}, box, {name: 'chest'})})).status, 200);
    assert.strictEqual(fs.readFileSync(path.join(world.agent_dir, 'data', 'chest', 'var-lib-box', 'box.db'), 'utf8'), 'rows');
});

// A new name that would lead to nothing, or to what another app left, is refused before
// anything is touched, and the app goes on running under the name it has
test('a rename is refused, with nothing changed, when what the app stores cannot go with it', async function (t) {
    const world = await world_start(t);
    fs.mkdirSync(path.join(world.agent_dir, 'data', 'store'), {recursive: true});
    assert.strictEqual(await visit(world), 'no orders yet');
    fs.writeFileSync(path.join(world.agent_dir, 'data', 'shop', 'files', 'orders.txt'), 'order 1041\n');

    const taken = await save(world, 'shop', 'store', {});
    assert.strictEqual(taken.status, 409, taken.body);
    assert.strictEqual(JSON.parse(taken.body).error, 'data/store is there already on laptop, left by an app of that name before: take it away there, or pick another name');
    assert.strictEqual(service_phase(world.app.service_by_name.shop), 'running');

    world.agent.kill('SIGKILL');
    await wait_until(() => world.app.remote_by_name.laptop.state.phase !== 'online');
    const away = await save(world, 'shop', 'mall', {});
    assert.strictEqual(away.status, 409, away.body);
    assert.strictEqual(JSON.parse(away.body).error, 'laptop is not connected, and what shop stores is there: rename it once laptop is back');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(world.config_path, 'utf8')).services.map(v => v.name), ['shop']);
    assert.strictEqual(fs.readFileSync(path.join(world.agent_dir, 'data', 'shop', 'files', 'orders.txt'), 'utf8'), 'order 1041\n');
});

// serviceman with a config file, one machine whose agent is on, and the shop on it, a program
// with a folder kept for it
async function world_start(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-rename-'));
    const out = {dir, agent_dir: path.join(dir, 'agent'), config_path: path.join(dir, 'serviceman.json'), port: await free_port(), lines: []};
    fs.writeFileSync(path.join(dir, 'shop.js'), SHOP);
    fs.writeFileSync(out.config_path, JSON.stringify({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'laptop', token: TOKEN}],
        services: [shop(out, 'shop', {})],
    }, null, 4));
    out.app = app_from_config(await profile_from_db(out.config_path));
    out.app.state_dir = path.join(dir, 'state');
    out.lines = out.app.log_lines;
    out.servers = await server_start(out.app);
    const argv = [AGENT, '--url', `http://127.0.0.1:${out.servers.control.address().port}`, '--token', TOKEN, '--docker', path.join(__dirname, 'bin', 'docker'), '--peer-port', '0'];
    out.agent = child_process.spawn(process.execPath, argv, {stdio: 'ignore', env: Object.assign({}, process.env, {SERVICEMAN_AGENT_DIR: out.agent_dir})});
    t.after(async function () {
        out.agent.kill('SIGKILL');
        programs_kill(out.agent_dir);
        for (const remote of out.app.remotes) {
            if (remote.state.socket !== null) {
                remote.state.socket.destroy();
            }
        }
        for (const server of [out.servers.server, out.servers.control]) {
            server.close();
            server.closeAllConnections();
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    await wait_until(() => out.app.remote_by_name.laptop.state.phase === 'online');
    return out;
}

function shop(world, name, more)
{
    return Object.assign({
        name,
        type: 'shell',
        remote: 'laptop',
        command: `exec ${process.execPath} ${path.join(world.dir, 'shop.js')} ${world.port}`,
        publish: {host: 'shop.test', port: world.port},
        folders: [{path: null}],
    }, more);
}

function save(world, name, name_new, more)
{
    return control(world, 'PUT', `/api/v1/services/${name}`, {service: shop(world, name_new, more)});
}

function control(world, method, path_asked, value)
{
    return fetch_host({port: world.servers.control.address().port, host: '127.0.0.1', path: path_asked, method, body: JSON.stringify(value)});
}

async function visit(world)
{
    const answer = await fetch_host({port: world.servers.server.address().port, host: 'shop.test', path: '/'});
    assert.strictEqual(answer.status, 200, answer.body);
    return answer.body;
}

async function wait_until(ready)
{
    const deadline = Date.now() + 10000;
    while (ready() !== true) {
        assert.ok(Date.now() < deadline, 'the condition never came true');
        await timers.setTimeout(25);
    }
}
