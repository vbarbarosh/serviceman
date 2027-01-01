const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const os = require('os');
const path = require('path');
const remote_is_busy = require('../src/main/src/helpers/remote_is_busy');
const remote_kind_of = require('../src/main/src/helpers/remote_kind_of');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');

const TOKEN = '0123456789abcdef0123456789abcdef';

// What a machine is drawn as is kept in the state folder and comes back in the status; what is no
// kind, and a machine the config has not, are refused
test('a machine drawn as a laptop stays so, on every page; nonsense is refused', async function (t) {
    const app = app_made(t);
    const port = await control_port(t, app);
    assert.deepStrictEqual(await call(port, 'PUT', '/api/v1/remotes/vps1/kind', {kind: 'laptop'}), {status: 200, body: {name: 'vps1', kind: 'laptop'}});
    assert.deepStrictEqual(state_read(app, 'remote_kinds.json'), {vps1: 'laptop'});

    const refused = [
        await call(port, 'PUT', '/api/v1/remotes/vps1/kind', {kind: 'toaster'}),
        await call(port, 'PUT', '/api/v1/remotes/vps1/kind', {}),
        await call(port, 'PUT', '/api/v1/remotes/ghost/kind', {kind: 'laptop'}),
    ];
    assert.deepStrictEqual(refused.map(v => [v.status, v.body.error]), [
        [400, 'kind is one of server, laptop, home'],
        [400, 'kind is one of server, laptop, home'],
        [404, 'No machine named "ghost"'],
    ]);

    // The status says it of every machine of the config, a server until set
    const {remotes} = (await call(port, 'GET', '/api/v1/status')).body;
    assert.deepStrictEqual(remotes.map(v => [v.name, v.kind, v.work]), [['vps1', 'laptop', false], ['vps2', 'server', false]]);
});

// An earlier version kept them in canvas.json: they are taken from there until one is set again,
// and are in one file at any time
test('what the machines were drawn as before is kept', function (t) {
    const app = app_made(t);
    const file = path.join(app.state_dir, 'canvas.json');
    fs.writeFileSync(file, JSON.stringify({machines: {vps1: {x: 120, y: -40, kind: 'laptop'}, vps2: {x: 0, y: 0}}}));
    assert.deepStrictEqual([remote_kind_of(app, 'vps1'), remote_kind_of(app, 'vps2')], ['laptop', 'server']);

    remote_kind_of.set(app, 'vps2', 'home');
    assert.deepStrictEqual([state_read(app, 'remote_kinds.json'), fs.existsSync(file)], [{vps1: 'laptop', vps2: 'home'}, false]);

    // Read again, as after a restart
    delete app.remote_kinds;
    assert.deepStrictEqual([remote_kind_of(app, 'vps1'), remote_kind_of(app, 'vps2')], ['laptop', 'home']);
});

test('a file of kinds that does not read is every machine a server, and a line in the log', function (t) {
    for (const [name, text] of [['remote_kinds.json', '{"vps1": "lap'], ['canvas.json', '{"machines": null}']]) {
        const app = app_made(t);
        fs.writeFileSync(path.join(app.state_dir, name), text);
        assert.strictEqual(remote_kind_of(app, 'vps1'), 'server', name);
        assert.strictEqual(app.log_lines.filter(v => v.includes('[remote_kinds_read_error]')).length, 1, name);
    }
});

// A service counts on the machine its copy runs on, or where it may run while none has started
test('a machine is at work: a copy starting there, a pull, apt, a Docker long action, a mend', function () {
    const docker = {kind: 'lines', ended_at: null, base: '/api/v1/remotes/vps1/docker'};
    const at_work = [
        {services: [service('vps1', 'starting', null)]},
        {services: [service('vps1', 'stopping', null)]},
        {services: [service('vps1', 'running', 'pulling')]},
        {services: [service(null, 'stopped', 'pulling')]},
        {streams: [docker]},
        {mending: ['vps1']},
        {state: {apt: {phase: 'running'}}},
    ];
    const at_rest = [
        {},
        {services: [service('vps1', 'running', null)]},
        {services: [service('vps2', 'starting', null)]},
        {services: [service('vps2', 'running', 'pulling')]},
        {streams: [Object.assign({}, docker, {ended_at: 1}), Object.assign({}, docker, {base: '/api/v1/remotes/vps2/docker'})]},
        {mending: ['vps2']},
        {state: {apt: {phase: 'ok'}}},
        {services: [service('vps1', 'starting', null)], state: {phase: 'offline', apt: {phase: 'running'}}},
    ];
    for (const [cases, expected] of [[at_work, true], [at_rest, false]]) {
        for (const item of cases) {
            assert.strictEqual(is_busy(item), expected, JSON.stringify(item));
        }
    }
});

function app_made(t)
{
    const config = config_from_json({listen: {host: '127.0.0.1', port: 0}, control: {host: 'serviceman.localhost', port: 0}, remotes: [{name: 'vps1', token: TOKEN}, {name: 'vps2', token: TOKEN.replace('0', '1')}], services: []}, __dirname);
    const app = app_from_config(config);
    app.state_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-kinds-'));
    t.after(() => fs.rmSync(app.state_dir, {recursive: true, force: true}));
    return app;
}

// serviceman up until the test ends: the port of its page
async function control_port(t, app)
{
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control, servers.socket]) {
            if ((door !== undefined) && (door !== null)) {
                door.close();
            }
        }
    });
    return servers.control.address().port;
}

// Whether vps1 is, online and idle but for what is given
function is_busy({services = [], streams = [], mending = [], state = {}})
{
    const app = {streams: new Map(streams.map((v, i) => [`s${i}`, v])), security: {mending: new Map(mending.map(v => [v, 'ufw_on']))}};
    return remote_is_busy(app, {name: 'vps1', state: Object.assign({phase: 'online', apt: null}, state)}, services);
}

// A service that may run on vps1, with one copy: on that machine, or placed nowhere yet
function service(remote, phase, doing)
{
    return {name: 'blog', remotes: ['vps1'], doing, instances: [{slot: 0, remote, phase}]};
}

function state_read(app, name)
{
    return JSON.parse(fs.readFileSync(path.join(app.state_dir, name), 'utf8'));
}

async function call(port, method, pathname, body)
{
    const answer = await fetch_host({port, host: '127.0.0.1', path: pathname, method, body: (body === undefined) ? undefined : JSON.stringify(body), headers: (body === undefined) ? {} : {'content-type': 'application/json'}});
    return {status: answer.status, body: JSON.parse(answer.body)};
}
