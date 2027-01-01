const app_folder_rig = require('./app_folder_rig');
const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const card_make = require('./card_make');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const door_inbound = require('../src/main/src/helpers/door_inbound');
const doors_table = require('../src/main/src/helpers/doors_table');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const http = require('http');
const kvm_stand_in = require('./kvm_stand_in');
const os = require('os');
const path = require('path');
const service_probe = require('../src/main/src/helpers/service_probe');
const test = require('node:test');
const timers = require('timers/promises');

// Says its variable and what `secrets TOKEN` prints where it runs, EDITION's own milliseconds after its
// start if it is a number; a websocket is taken
const PROGRAM = `#!/usr/bin/env node
const child_process = require('child_process');
const server = require('http').createServer(function (req, res) {
    const said = child_process.spawnSync('secrets', ['TOKEN'], {encoding: 'utf8'});
    res.end(process.env.EDITION + ', ' + ((said.error === undefined) ? said.stdout.trim() : 'no secrets here'));
});
server.on('upgrade', function (req, socket) {
    socket.end('HTTP/1.1 101 Switching Protocols\\r\\nupgrade: websocket\\r\\nconnection: Upgrade\\r\\n\\r\\n');
});
setTimeout(() => server.listen(Number(process.env.PORT), '0.0.0.0'), Number(process.env.EDITION) || 0);
`;

// Says how many times it was asked
const COUNTER = `#!/usr/bin/env node
let asked = 0;
require('http').createServer((q, s) => s.end(String(++asked))).listen(Number(process.env.PORT), '0.0.0.0');
`;

test('a visit at a machine\'s door finds a program in an image as it is now, whatever changed while it slept, at another machine\'s door too', async function (t) {
    await changes_walked(t, program('notes'));
});

test('so does one of a program on the machine itself', async function (t) {
    await changes_walked(t, program('notes', {image: undefined, publish: {host: 'notes.localhost', port: await free_port()}}));
});

test('a container is woken by its machine\'s door while it is what its service is now, and made anew by serviceman when it is not', async function (t) {
    const site = {name: 'site', type: 'docker', remotes: ['vps1'], image: 'demo/site', env: {EDITION: 'first'}, publish: {host: 'site.localhost', port: 8080}};
    const rig = await doors_rig(t, [site]);
    assert.strictEqual((await visit(rig, 'vps2', 'site'))[0], 200, 'never started, and asked of vps1 by vps2');
    const first = made(rig, 'site');
    await asleep(rig, 'site');
    assert.strictEqual((await visit(rig, 'vps1', 'site'))[0], 200);
    assert.strictEqual(made(rig, 'site'), first);

    // A docker service reads no secrets: one written down for it changes nothing
    await asleep(rig, 'site');
    await secret_save(rig, 'site', 'one');
    assert.strictEqual((await visit(rig, 'vps1', 'site'))[0], 200);
    assert.strictEqual(made(rig, 'site'), first);

    await asleep(rig, 'site');
    await definition_save(rig, Object.assign({}, site, {env: {EDITION: 'second'}}));
    assert.strictEqual((await visit(rig, 'vps1', 'site'))[0], 200);
    assert.notStrictEqual(made(rig, 'site'), first);
    assert.deepStrictEqual(rig.containers()['serviceman-site'].env, {EDITION: 'second'});
});

// Nothing of its definition changed: what its container is made of did, on the machine. The door is told
// with the beat that says so
test('a program whose machine has another video card than before is not woken in the container it had', async function (t) {
    const card = card_make(fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-card-')), {});
    t.after(() => fs.rmSync(card, {recursive: true, force: true}));
    const rig = await doors_rig(t, [program('notes', {devices: ['gpu']})], Object.assign({SERVICEMAN_STATS_MS: '200'}, kvm_stand_in('/nowhere/kvm', card)));
    for (const [cards, devices] of [[{}, []], [{renderD128: {driver: 'amdgpu', mode: 0o660}}, ['/dev/dri/renderD128']], [{}, []]]) {
        card_make(card, cards);
        await rig.until(() => (Object.keys(rig.app.remote_by_name.vps1.state.resources.gpu_nodes).length === devices.length), 'the machine says so');
        await doors_told(rig);
        assert.deepStrictEqual(await visit(rig, 'vps1', 'notes'), [200, 'first, no secrets here']);
        assert.deepStrictEqual(rig.containers()['serviceman-notes'].devices, devices);
        await asleep(rig, 'notes');

        // The same card: the door wakes it by itself
        const container = made(rig, 'notes');
        const adopted = adopted_last(rig);
        assert.deepStrictEqual(await visit(rig, 'vps1', 'notes'), [200, 'first, no secrets here']);
        await rig.until(() => adopted_last(rig) !== adopted, 'woken by the machine');
        assert.strictEqual(made(rig, 'notes'), container);
        await asleep(rig, 'notes');
    }
});

test('a program whose install line changed while it slept has its folder brought up to date before a visit at the door is answered', async function (t) {
    const rig = await doors_rig(t, [program('notes', {lifecycle: {install: 'bin/one', update: 'bin/two'}})]);
    for (const line of ['one', 'two']) {
        fs.writeFileSync(path.join(rig.folder_of('notes'), 'bin', line), `#!/bin/sh\necho ${line} >> lines\n`, {mode: 0o755});
    }
    await visit(rig, 'vps1', 'notes');
    await asleep(rig, 'notes');
    await visit(rig, 'vps1', 'notes');
    assert.strictEqual(fs.readFileSync(path.join(rig.folder_of('notes'), 'lines'), 'utf8'), 'one\n');

    await asleep(rig, 'notes');
    await definition_save(rig, program('notes', {lifecycle: {install: 'bin/one # again', update: 'bin/two'}}));
    assert.deepStrictEqual(await visit(rig, 'vps1', 'notes'), [200, 'first, no secrets here']);
    assert.strictEqual(fs.readFileSync(path.join(rig.folder_of('notes'), 'lines'), 'utf8'), 'one\ntwo\n');
});

test('with serviceman away a machine\'s door wakes what is as it was left, and nothing that has changed since', async function (t) {
    const rig = await doors_rig(t, [program('same'), program('changed')]);
    for (const name of ['same', 'changed']) {
        assert.deepStrictEqual(await visit(rig, 'vps1', name), [200, 'first, no secrets here']);
        await asleep(rig, name);
    }
    await secret_save(rig, 'changed', 'one');
    await rig.serviceman_stop();

    assert.deepStrictEqual(await visit(rig, 'vps1', 'same'), [200, 'first, no secrets here']);
    assert.deepStrictEqual(await visit(rig, 'vps1', 'changed'), [503, '503 Service Unavailable\n']);
    assert.deepStrictEqual(['same', 'changed'].map(v => rig.containers()[`serviceman-${v}`].running), [true, false]);
});

test('the waiting page of a start asks serviceman how it stands through the door, and who comes meanwhile waits for the program', async function (t) {
    // Longer than a visitor waits before the page (QUICK_START_MS)
    const rig = await doors_rig(t, [program('notes', {env: {EDITION: '3500'}})]);
    const page = await door_fetch(rig, 'vps1', 'notes', '/', {accept: 'text/html'});
    assert.strictEqual(page.status, 503);
    assert.match(page.body, /Starting Notes/i);
    const meanwhile = visit(rig, 'vps1', 'notes');

    const said = [];
    while (said[said.length - 1] !== 'running') {
        assert.ok(said.length < 200, 'the page is never told that it runs');
        said.push(JSON.parse((await door_fetch(rig, 'vps1', 'notes', '/__serviceman__/status.json')).body).phase);
        await timers.setTimeout(50);
    }
    assert.strictEqual(said[0], 'starting');
    assert.deepStrictEqual(await meanwhile, [200, '3500, no secrets here']);
    assert.deepStrictEqual(await visit(rig, 'vps1', 'notes'), [200, '3500, no secrets here']);
});

test('a request a machine hands on for another machine\'s door is held to that door\'s rule, and to the names that lead to that machine', function () {
    function service(name, remote) {
        return {name, type: 'external', remote, publish: {host: `${name}.internal`}, upstream: '127.0.0.1:8080'};
    }
    const [vps1, vps2] = app_folder_rig.REMOTES;
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [
            Object.assign({inbound: {'notes.example.com': 'notes'}}, vps1),
            Object.assign({inbound: {
                'notes.example.net': {service: 'notes', auth: 'gate'},
                'aside.example.net': {service: 'notes', off: true},
                'other.example.net': 'other',
                'walled.example.net': {service: 'other', auth: 'wall'},
                '*.apps.example.net': '*',
            }}, vps2),
        ],
        services: [service('notes', 'vps1'), service('wall', 'vps1'), service('other', 'vps2'), service('gate', 'vps2')],
    }, '/srv/serviceman'));
    function reached(host, pathname, tunnel_peer) {
        const said = door_inbound(app, {headers: {}, socket: {tunnel_from: 'vps1', tunnel_peer}}, host, pathname);
        return (said.service === null) ? null : [said.service.name, (said.wall === null) ? null : said.wall.name];
    }

    // vps2's door asked vps1 for a service, and for a wall of one: each behind what that door has before it
    assert.deepStrictEqual(reached('notes.example.net', '/', true), ['notes', 'gate']);
    assert.deepStrictEqual(reached('walled.example.net', '/auth/sidecar', true), ['wall', null]);

    // What vps2 answers itself or has set aside, a name serviceman routes, vps1's own and nobody's
    for (const host of ['other.example.net', 'aside.example.net', 'notes.apps.example.net', 'notes.example.com', 'nobody.example.net']) {
        assert.strictEqual(reached(host, '/', true), null, host);
    }

    // And a visitor at vps1's own door reaches no name of vps2's
    assert.strictEqual(reached('notes.example.net', '/', false), null);
});

test('visitors who come while a machine\'s door wakes a service wait for that one start, whatever serviceman hears of it meanwhile', async function (t) {
    const rig = await doors_rig(t, [program('notes', {env: {EDITION: '1500'}})]);
    await visit(rig, 'vps1', 'notes');
    await asleep(rig, 'notes');

    // The machine says every few seconds which names its door was asked for: serviceman finds the container
    // that runs, and takes it for one that answers
    const first = visit(rig, 'vps1', 'notes');
    await rig.until(() => rig.containers()['serviceman-notes'].running, 'the door wakes it');
    await service_probe(rig.app, rig.app.service_by_name.notes);
    const others = await Promise.all(['vps1', 'vps2'].map(v => visit(rig, v, 'notes')));
    assert.deepStrictEqual([await first].concat(others), Array(3).fill([200, '1500, no secrets here']));
});

test('a service started and stopped has its machine\'s door ask nothing of the others there', async function (t) {
    const rig = await doors_rig(t, [program('notes'), program('other')]);
    fs.writeFileSync(path.join(rig.folder_of('notes'), 'bin/run'), COUNTER, {mode: 0o755});
    await visit(rig, 'vps1', 'notes');
    const [, before] = await visit(rig, 'vps1', 'notes');
    await visit(rig, 'vps1', 'other');
    await asleep(rig, 'other');
    assert.deepStrictEqual(await visit(rig, 'vps1', 'notes'), [200, String(Number(before) + 1)]);
});

// One program slept through each change there is, and is visited after it at another machine's door or at its
// own machine's: the visit is answered by the program as it is now, and by the same one while nothing changed
async function changes_walked(t, service)
{
    const rig = await doors_rig(t, [service]);
    const second = Object.assign({}, service, {env: {EDITION: 'second'}});
    const changes = [
        {door: 'vps2', wanted: 'first, no secrets here'},
        {door: 'vps2', secret: 'one', wanted: 'first, one'},
        {door: 'vps1', secret: 'two', wanted: 'first, two'},
        {door: 'vps1', definition: second, wanted: 'second, two'},
        {door: 'vps1', secret: '', wanted: 'second, no secrets here'},
        {door: 'vps1', secret: 'three', wanted: 'second, three'},
    ];
    for (const change of changes) {
        const said = JSON.stringify(change);
        if (change.secret !== undefined) {
            await secret_save(rig, 'notes', change.secret);
        }
        if (change.definition !== undefined) {
            await definition_save(rig, change.definition);
        }
        assert.deepStrictEqual(await visit(rig, change.door, 'notes'), [200, change.wanted], said);
        await asleep(rig, 'notes');

        // Nothing changed: the machine wakes it by itself, and serviceman hears of it
        const adopted = adopted_last(rig);
        assert.deepStrictEqual(await visit(rig, change.door, 'notes'), [200, change.wanted], `${said}, again`);
        await rig.until(() => adopted_last(rig) !== adopted, `${said}, woken by the machine`);
        await asleep(rig, 'notes');
    }

    // A websocket wakes one only serviceman can start, too
    await secret_save(rig, 'notes', 'four');
    assert.strictEqual(await websocket_status(rig, 'vps2', 'notes'), 101);
    assert.deepStrictEqual(await visit(rig, 'vps2', 'notes'), [200, 'second, four']);
}

// vps1, where the services run, answers <name>.example.com at its door; vps2 answers <name>.example.net,
// and its agent asks vps1's for them over the tailnet, 127.0.0.1 here. `env` is more for vps1's
async function doors_rig(t, services, env)
{
    const names = services.map(v => v.name);
    const [vps1, vps2] = app_folder_rig.REMOTES;
    const remotes = [
        Object.assign({inbound: Object.fromEntries(names.map(v => [`${v}.example.com`, v]))}, vps1),
        Object.assign({inbound: Object.fromEntries(names.map(v => [`${v}.example.net`, v]))}, vps2),
    ];
    const rig = await app_folder_rig(t, {remotes, services}, []);
    for (const service of services.filter(v => (v.type === 'shell'))) {
        fs.mkdirSync(path.join(rig.folder_of(service.name), 'bin'), {recursive: true});
        fs.writeFileSync(path.join(rig.folder_of(service.name), 'bin/run'), PROGRAM, {mode: 0o755});
    }
    await rig.machine_start('vps1', Object.assign({SERVICEMAN_HTTP_SOCKET_MODE: '0600', SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port())}, env));
    await rig.machine_start('vps2', {SERVICEMAN_HTTP_SOCKET_MODE: '0600', SERVICEMAN_PEER_PORT: '0'});
    await rig.until(() => fs.existsSync(door_of(rig, 'vps1')) && fs.existsSync(door_of(rig, 'vps2')), 'both doors are open');
    await doors_told(rig);
    return rig;
}

function door_of(rig, machine)
{
    return path.join(rig.dir, machine, 'http.sock');
}

// Each machine holds the table that is written for it now
async function doors_told(rig)
{
    await rig.until(() => rig.app.remotes.every(v => (v.state.doors_told === doors_table(rig.app, v).version)), 'the doors are told');
}

// A program as the config has it, in the folder of its name
function program(name, more)
{
    return Object.assign({name, type: 'shell', remotes: ['vps1'], image: 'node:26-alpine', command: 'bin/run', cwd: name, env: {EDITION: 'first'}, publish: {host: `${name}.localhost`, port: 8080}}, more);
}

function door_fetch(rig, machine, name, asked, headers)
{
    return fetch_host({socket: door_of(rig, machine), host: `${name}.example.${(machine === 'vps1') ? 'com' : 'net'}`, path: asked, token: null, headers});
}

// What a visitor gets at a machine's door: [200, 'first, one']
async function visit(rig, machine, name)
{
    const answer = await door_fetch(rig, machine, name, '/');
    return [answer.status, answer.body];
}

function websocket_status(rig, machine, name)
{
    return new Promise(function (resolve, reject) {
        const request = http.request({socketPath: door_of(rig, machine), headers: {host: `${name}.example.net`, connection: 'upgrade', upgrade: 'websocket'}});
        request.on('response', v => resolve(v.statusCode));
        request.on('upgrade', v => resolve(v.statusCode));
        request.on('error', reject);
        request.end();
    });
}

// Put to sleep, as Stop does
async function asleep(rig, name)
{
    await rig.until(() => phase_of(rig, name) === 'running', `${name} runs`);
    assert.strictEqual((await rig.call('POST', `/api/v1/services/${name}/stop`)).status, 202);
    await rig.until(() => phase_of(rig, name) === 'stopped', `${name} sleeps`);
}

function phase_of(rig, name)
{
    return rig.app.service_by_name[name].state.instances[0].phase;
}

async function secret_save(rig, name, value)
{
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: name, name: 'TOKEN', value})).status, 200);
    await doors_told(rig);
}

async function definition_save(rig, service)
{
    assert.strictEqual((await rig.call('PUT', `/api/v1/services/${service.name}`, {service})).status, 200);
    await doors_told(rig);
}

// The last line of the log that says a machine woke it, with its time
function adopted_last(rig)
{
    return rig.app.log_lines.findLast(v => v.includes('[service_adopt_ok] service=notes'));
}

// Which container it is: the port docker picked when it was made
function made(rig, name)
{
    return rig.containers()[`serviceman-${name}`].host_port;
}
