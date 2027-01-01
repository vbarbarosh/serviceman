const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const http = require('http');
const link_read = require('../src/helpers/link_read');
const link_send_message = require('../src/helpers/link_send_message');
const os = require('os');
const path = require('path');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');

const TOKEN = '0123456789abcdef0123456789abcdef';
const HARDWARE = {cpu: {model: 'AMD Ryzen 7 7700', cores: 8}, memory: {total: 1024, modules: [], swaps: []}, gpus: [], pci: []};

test('a machine\'s hardware is read when it is asked, and its last answer is given while it is away', async function (t) {
    const running = await serviceman_start(t);
    assert.deepStrictEqual(await hardware_ask(running, 'ghost'), {status: 404, body: {error: 'no remote named "ghost"'}});
    assert.deepStrictEqual(await hardware_ask(running, 'vps1'), {status: 409, body: {error: 'vps1 is not connected, and its hardware is read on it'}});

    const machine = await machine_dial(t, running, ['hardware'], () => ({ok: true, value: HARDWARE}));
    assert.deepStrictEqual(machine.asked.filter(v => (v === 'hardware')), [], 'nothing asks it by itself');
    assert.deepStrictEqual(await hardware_ask(running, 'vps1'), {status: 200, body: Object.assign({away: false}, HARDWARE)});
    await hardware_ask(running, 'vps1');
    assert.strictEqual(machine.asked.filter(v => (v === 'hardware')).length, 2, 'asked anew each time');
    const status = await call(running, 'GET', '/api/v1/status');
    assert.strictEqual(JSON.stringify(status.body).includes('Ryzen'), false, 'the status does not carry it');

    machine.socket.destroy();
    await wait_until(() => (running.app.remote_by_name.vps1.state.phase !== 'online'));
    assert.deepStrictEqual(await hardware_ask(running, 'vps1'), {status: 200, body: Object.assign({away: true}, HARDWARE)});
});

test('an agent from before it is told so and not asked, and one that fails says why', async function (t) {
    const running = await serviceman_start(t);
    const old = await machine_dial(t, running, ['uptime'], () => ({ok: true, value: HARDWARE}));
    assert.deepStrictEqual(await hardware_ask(running, 'vps1'), {status: 400, body: {error: 'the agent on vps1 is from before reading the hardware: an update brings it', old_agent: true}});
    assert.strictEqual(old.asked.includes('hardware'), false);
    old.socket.destroy();
    await wait_until(() => (running.app.remote_by_name.vps1.state.phase !== 'online'));

    await machine_dial(t, running, ['hardware'], () => ({ok: false, error: 'out of files'}));
    assert.deepStrictEqual(await hardware_ask(running, 'vps1'), {status: 502, body: {error: 'remote vps1: out of files'}});
});

// The charts go to a token that may read them; what a machine is made of does not
test('a machine\'s hardware is the owner\'s alone', async function (t) {
    const running = await serviceman_start(t);
    assert.strictEqual(control_route_right('GET', '/api/v1/remotes/vps1/hardware'), null);
    const {token} = (await call(running, 'POST', '/api/v1/tokens', {label: 'the notes agent', remotes: ['*'], rights: ['status', 'metrics', 'processes', 'disks']})).body;
    const refused = await call(running, 'GET', '/api/v1/remotes/vps1/hardware', null, token);
    assert.deepStrictEqual([refused.status, refused.body.error], [403, 'the token "the notes agent" has no right to this']);
});

// serviceman with vps1, not dialled in yet; closed with the test
async function serviceman_start(t)
{
    const app = app_from_config(config_from_json({listen: {host: '127.0.0.1', port: 0}, control: {host: 'serviceman.localhost', port: 0}, remotes: [{name: 'vps1', token: TOKEN}], services: []}, __dirname));
    app.state_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-hardware-'));
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        fs.rmSync(app.state_dir, {recursive: true, force: true});
    });
    return {app, port: servers.control.address().port};
}

// An agent played by hand, which can do what `can` names: asked for the hardware it says what `answer`
// gives, and to anything else that it cannot. `asked` is what it was asked so far
async function machine_dial(t, running, can, answer)
{
    const asked = [];
    const socket = await new Promise(function (resolve, reject) {
        const request = http.request({host: '127.0.0.1', port: running.port, path: '/api/v1/remote', headers: {connection: 'Upgrade', upgrade: 'serviceman', authorization: `Bearer ${TOKEN}`}});
        request.on('upgrade', (res, upgraded) => resolve(upgraded));
        request.on('error', reject);
        request.end();
    });
    t.after(() => socket.destroy());
    socket.on('error', function () {});
    link_read(socket, function (kind, body) {
        const message = (kind === 'm') ? JSON.parse(body.toString('utf8')) : {};
        if (message.type === 'call') {
            asked.push(message.method);
            link_send_message(socket, Object.assign({type: 'reply', id: message.id}, (message.method === 'hardware') ? answer() : {ok: false, error: `no ${message.method} here`}));
        }
    });
    link_send_message(socket, {
        type: 'hello',
        agent: '1.40.1',
        resources: {hostname: 'vps1', platform: 'linux', arch: 'x64', node: process.version, docker: null, can, addresses: [], cpu: {count: 1, model: 'cpu'}, mem: {total: 1024*1024*1024}, disk: {path: '/', total: 1024*1024*1024, free: 1024*1024}},
        stats: {mem_free: 1024*1024, disk_free: 1024*1024, uptime_ms: 1000, load: 0},
    });
    await wait_until(() => (running.app.remote_by_name.vps1.state.phase === 'online'));
    return {asked, socket};
}

async function hardware_ask(running, name)
{
    return await call(running, 'GET', `/api/v1/remotes/${name}/hardware`);
}

async function call(running, method, pathname, json = null, token = fetch_host.OWNER_TOKEN)
{
    const headers = {authorization: `Bearer ${token}`};
    const answer = await fetch_host({port: running.port, host: 'serviceman.localhost', path: pathname, method, headers, body: (json === null) ? undefined : JSON.stringify(json)});
    return {status: answer.status, body: JSON.parse(answer.body)};
}

async function wait_until(ready)
{
    const deadline = Date.now() + 10000;
    while (ready() === false) {
        if (Date.now() > deadline) {
            throw new Error('not in time');
        }
        await new Promise(v => setTimeout(v, 20));
    }
}
