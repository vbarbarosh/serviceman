const agent_device_open = require('../src/agent/src/agent_device_open');
const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const fs = require('fs');
const kvm_stand_in = require('./kvm_stand_in');
const net = require('net');
const os = require('os');
const path = require('path');
const test = require('node:test');

const USER = os.userInfo().username;

// What an app that wants the device says of it: open to read and write, or what the system said
const PROGRAM = `#!/usr/bin/env node
const fs = require('fs');
require('http').createServer(function (req, res) {
    try {
        fs.accessSync('/dev/kvm', fs.constants.R_OK | fs.constants.W_OK);
        res.end('open');
    }
    catch (error) {
        res.end(error.code);
    }
}).listen(Number(process.env.PORT), '0.0.0.0');
`;
const FILES = [app_folder_rig.file('bin/run', PROGRAM, 0o755)];

test('a call that asks for /dev/kvm gets it, one that does not gets none, and a new version keeps what the app has', async function (t) {
    const {rig} = await machine_make(t, 0o660);
    const phone = await rig.put('phone', FILES, {devices: '/dev/kvm'});
    assert.deepStrictEqual([phone.status, phone.body.devices], [201, ['/dev/kvm']], JSON.stringify(phone.body));
    const plain = await rig.put('plain', FILES);
    assert.deepStrictEqual([plain.status, plain.body.devices], [201, []], JSON.stringify(plain.body));
    assert.deepStrictEqual([await rig.page_of('phone'), await rig.page_of('plain')], [[200, 'open'], [200, 'ENOENT']]);
    assert.deepStrictEqual(rig.config_kept().services.map(v => v.devices), [['/dev/kvm'], undefined]);
    assert.deepStrictEqual(Object.keys(rig.config_kept().services[0]), ['name', 'type', 'remote', 'image', 'devices', 'command', 'cwd', 'publish', 'policy']);

    const made = rig.docker_commands().filter(v => v.startsWith('run -d '));
    const gid = String(fs.statSync(process.env.SERVICEMAN_TEST_KVM).gid);
    assert.deepStrictEqual(made.map(devices_of), [`--device /dev/kvm --group-add ${gid}`, '']);

    // The address is read for a new app alone, as its image is: neither what it asks for nor what
    // it leaves out changes one that is there
    const next = await rig.put('phone', FILES);
    assert.deepStrictEqual([next.status, next.body.devices, await rig.page_of('phone')], [200, ['/dev/kvm'], [200, 'open']]);
    const asked = await rig.put('plain', FILES, {devices: '/dev/kvm,/dev/sda'});
    assert.deepStrictEqual([asked.status, asked.body.devices, await rig.page_of('plain')], [200, [], [200, 'ENOENT']]);
});

// The set-up lines fetch and build: what they print and run is the app's too, and none needs it
test('bin/configure and bin/build are given no device', async function (t) {
    const {rig} = await machine_make(t, 0o660);
    const made = await rig.put('phone', FILES.concat(['bin/configure', 'bin/build'].map(v => app_folder_rig.file(v, '#!/bin/sh\ntrue\n', 0o755))), {devices: '/dev/kvm'});
    assert.strictEqual(made.status, 201, JSON.stringify(made.body));
    const steps = rig.docker_commands().filter(v => v.startsWith('run --rm '));
    assert.deepStrictEqual(steps.map(devices_of), ['', '']);
});

test('any other device is refused before the zip is read, however it is asked for, and nothing is written', async function (t) {
    const {rig} = await machine_make(t, 0o660);
    const token = await rig.token_make('an agent');
    const refused = {
        '/dev/sda': '/dev/sda',
        '/dev/kvm,/dev/mem': '/dev/mem',
        '/dev/kvm/../sda': '/dev/kvm/../sda',
        '/dev/../dev/kvm': '/dev/../dev/kvm',
        '/dev/kvm:/dev/kvm:rwm': '/dev/kvm:/dev/kvm:rwm',
        '["/dev/kvm"]': '["/dev/kvm"]',
        'kvm': 'kvm',
        '/dev/kvm --privileged': '/dev/kvm --privileged',
        '/dev': '/dev',
    };
    for (const devices of Object.keys(refused)) {
        const answer = await rig.put('phone', [], {devices}, token);
        assert.deepStrictEqual(answer, {status: 400, body: {error: `an app is given /dev/kvm of its machine and no other device, not ${JSON.stringify(refused[devices])}`, step: 'check', said: []}}, devices);
    }

    // Named twice in the address, the second is looked at as the first is
    const twice = await rig.call('PUT', `${rig.path_of('phone', {devices: '/dev/kvm'})}&devices=/dev/mem`, Buffer.from('zip'), token);
    assert.deepStrictEqual([twice.status, twice.body.step, twice.body.error], [400, 'check', 'an app is given /dev/kvm of its machine and no other device, not "/dev/mem"']);
    rig.nothing_left('phone');

    // One device asked for twice is one, and no device is none
    const same = await rig.put('phone', FILES, {devices: ' /dev/kvm,/dev/kvm,'}, token);
    assert.deepStrictEqual([same.status, same.body.devices], [201, ['/dev/kvm']], JSON.stringify(same.body));
    const none = await rig.put('plain', FILES, {devices: ''}, token);
    assert.deepStrictEqual([none.status, none.body.devices], [201, []], JSON.stringify(none.body));
});

test('a machine with no /dev/kvm, one that keeps it closed, and one whose agent does not say are refused in words, and nothing is written', async function (t) {
    const {rig, file, agent} = await machine_make(t, 0o000);
    const vps1 = rig.app.remote_by_name.vps1;
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'closed'});
    assert.deepStrictEqual(await rig.put('phone', [], {devices: '/dev/kvm'}), refusal(`vps1 keeps /dev/kvm closed to ${USER}, who runs its agent: the page of vps1 opens it, or says how`));

    fs.rmSync(file);
    assert.deepStrictEqual(await rig.put('phone', [], {devices: '/dev/kvm'}), refusal('vps1 has no /dev/kvm'));
    await rig.until(async () => (Object.keys(await devices_in_status(rig)).length === 0), 'the machine says it has none');

    // An agent from before this says nothing of its devices, asked again or not
    agent.kill('SIGKILL');
    await rig.until(() => (vps1.state.phase !== 'online'), 'vps1 is gone');
    await rig.machine_start('vps1', {NODE_OPTIONS: `--require ${agent_before(rig)}`});
    assert.strictEqual(await devices_in_status(rig), null);
    assert.deepStrictEqual(await rig.put('phone', [], {devices: '/dev/kvm'}), refusal('vps1 has an agent from before an app was given a device: it updates itself within a minute, and its page says how it stands'));
    assert.strictEqual((await rig.put('plain', FILES)).status, 201, 'an app that asks for none goes there as before');
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/plain')).status, 200);
    fs.rmSync(rig.folder_of('plain'), {recursive: true});
    assert.deepStrictEqual([rig.config_kept().services, fs.existsSync(rig.folder_of('phone')), Object.keys(rig.app.apps_making)], [[], false, []]);
});

// The config, or the app's page, may name the device on a machine that does not give it: the start
// says so before it fetches an image, and a machine it is moved to is asked first
test('an app is not started, nor moved, where its device is not open', async function (t) {
    const {rig, file} = await machine_make(t, 0o660);
    assert.strictEqual((await rig.put('phone', FILES, {devices: '/dev/kvm'})).status, 201);
    await rig.machine_start('vps2', kvm_stand_in('/nowhere/kvm'));
    const plan = await rig.call('GET', '/api/v1/services/phone/move?to=vps2');
    assert.deepStrictEqual([plan.status, plan.body.stops, plan.body.things], [200, ['phone is given /dev/kvm, and vps2 has no /dev/kvm'], []], JSON.stringify(plan.body));
    const moved = await rig.call('POST', '/api/v1/services/phone/move', {to: 'vps2'});
    assert.strictEqual(moved.status, 409, JSON.stringify(moved.body));
    assert.match(moved.body.error, /phone is given \/dev\/kvm, and vps2 has no \/dev\/kvm/);
    assert.deepStrictEqual([rig.config_kept().services[0].remote, await rig.page_of('phone')], ['vps1', [200, 'open']]);

    assert.strictEqual((await rig.call('POST', '/api/v1/services/phone/stop')).status, 202);
    await rig.until(() => (rig.app.service_by_name.phone.state.instances.every(v => v.phase === 'stopped')), 'phone is stopped');
    fs.chmodSync(file, 0o000);
    await rig.until(async () => ((await devices_in_status(rig))['/dev/kvm'] === 'closed'), 'the machine says it is closed');
    const before = rig.docker_commands().length;
    const closed = await rig.page_of('phone');
    assert.strictEqual(closed[0], 502);
    assert.match(closed[1], new RegExp(`vps1 keeps /dev/kvm closed to ${USER}`));
    assert.deepStrictEqual(rig.docker_commands().slice(before).filter(v => /^(run|start|pull) /.test(v)), []);

    // Opened again, it starts, with nothing else done
    fs.chmodSync(file, 0o660);
    assert.deepStrictEqual(await rig.page_of('phone'), [200, 'open']);
});

// The agent looks at the device by itself, in every beat, and the press opens it through the root
// half: neither the agent nor serviceman is started again
test('a closed device turns open in the status once it is, by hand or by the press', async function (t) {
    const root = await root_make(t);
    const {rig, file} = await machine_make(t, 0o000, {SERVICEMAN_ROOT_SOCKET: root.socket});
    root.kvm = file;
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'closed'});
    fs.chmodSync(file, 0o660);
    await rig.until(async () => ((await devices_in_status(rig))['/dev/kvm'] === 'open'), 'opened by hand, the status says so');
    fs.chmodSync(file, 0o000);
    await rig.until(async () => ((await devices_in_status(rig))['/dev/kvm'] === 'closed'), 'closed by hand, the status says so');

    assert.deepStrictEqual(await press(rig, {device: '/dev/sda'}), {status: 400, body: {error: 'device is /dev/kvm: an app is given no other'}});
    assert.deepStrictEqual(await press(rig, {device: ['/dev/kvm']}), {status: 400, body: {error: 'device is /dev/kvm: an app is given no other'}});
    assert.deepStrictEqual(await rig.call('POST', '/api/v1/remotes/vps9/devices/open', {device: '/dev/kvm'}), {status: 404, body: {error: 'no remote named "vps9"'}});
    assert.deepStrictEqual(await rig.call('POST', '/api/v1/remotes/vps2/devices/open', {device: '/dev/kvm'}), {status: 409, body: {error: 'vps2 is not connected'}});

    // A token that may put apps there may ask for the device, and not open it
    const refused = await rig.call('POST', '/api/v1/remotes/vps1/devices/open', {device: '/dev/kvm'}, await rig.token_make('an agent'));
    assert.strictEqual(refused.status, 403, JSON.stringify(refused.body));
    assert.deepStrictEqual(root.asked, []);

    assert.deepStrictEqual(await press(rig, {device: '/dev/kvm', user: 'root'}), {status: 200, body: {remote: 'vps1', devices: {'/dev/kvm': 'open'}}});
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'open'}, 'the page shows it with the answer');
    assert.deepStrictEqual(root.asked, [{device: '/dev/kvm'}], 'the root half is told the device alone: whose agent it serves is its own to know');
    assert.strictEqual((await rig.put('phone', FILES, {devices: '/dev/kvm'})).status, 201);
    assert.deepStrictEqual(await rig.page_of('phone'), [200, 'open']);
    assert.ok(rig.app.log_lines.some(v => v.includes('[device_opened] remote=vps1 device=/dev/kvm')));
});

test('a press where no root half is there, or an agent from before, says what to do', async function (t) {
    const {rig} = await machine_make(t, 0o000, {SERVICEMAN_STATS_MS: '600000'});
    const {resources} = rig.app.remote_by_name.vps1.state;
    assert.deepStrictEqual(await press(rig, {device: '/dev/kvm'}), {status: 502, body: {error: 'remote vps1: a click opens a device only through the root agent, and this machine has none; its page says how to install it, or how it is done by hand'}});
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'closed'});
    resources.can = resources.can.filter(v => (v !== 'device_open'));
    assert.deepStrictEqual(await press(rig, {device: '/dev/kvm'}), {status: 400, body: {error: 'the agent on vps1 is from before opening a device; it is asked to update, and can once it has'}});
});

// serviceman with vps1 dialled in, whose /dev/kvm is `file` with this mode (kvm_stand_in)
async function machine_make(t, mode, env)
{
    const rig = await app_folder_rig(t, {}, []);
    const file = path.join(rig.dir, 'kvm');
    fs.writeFileSync(file, '');
    fs.chmodSync(file, mode);
    process.env.SERVICEMAN_TEST_KVM = file;
    const agent = await rig.machine_start('vps1', Object.assign({SERVICEMAN_STATS_MS: '200'}, kvm_stand_in(file), env));
    return {rig, file, agent};
}

// The root half of vps1 on a socket of its own: it answers a ping, and opens the device as the real
// one does (agent_device_open), on a machine under a folder whose udevadm opens root.kvm
async function root_make(t)
{
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-root-'));
    const out = {socket: path.join(base, 'root.sock'), kvm: null, asked: []};
    const server = net.createServer(function (socket) {
        socket.once('data', async function (chunk) {
            const job = JSON.parse(chunk.toString('utf8'));
            let value = {};
            if (job.method === 'device_open') {
                out.asked.push(job.params);
                fs.rmSync(path.join(base, 'dev'), {recursive: true, force: true});
                fs.mkdirSync(path.join(base, 'dev'));
                fs.symlinkSync(out.kvm, path.join(base, 'dev', 'kvm'));
                value = await agent_device_open({security_root_dir: base}, USER, job.params);
            }
            socket.end(`${JSON.stringify({type: 'reply', ok: true, value})}\n`);
        });
        socket.on('error', () => null);
    });
    fs.mkdirSync(path.join(base, 'usr', 'bin'), {recursive: true});
    fs.writeFileSync(path.join(base, 'usr', 'bin', 'udevadm'), `#!/bin/sh\nif [ "$1" = trigger ] && grep -q 'OWNER="${USER}"' ${base}/etc/udev/rules.d/*.rules; then chmod 600 ${base}/dev/kvm; fi\n`, {mode: 0o755});
    await new Promise(v => server.listen(out.socket, v));
    t.after(function () {
        server.close();
        fs.rmSync(base, {recursive: true, force: true});
    });
    return out;
}

// A file that makes an agent one from before devices, loaded before it: nothing it says names them
function agent_before(rig)
{
    const file = path.join(rig.dir, 'agent_before.js');
    fs.writeFileSync(file, `const devices = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'helpers', 'program_devices.js'))});\ndevices.here = () => undefined;\n`);
    return file;
}

async function devices_in_status(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => (v.name === 'vps1')).machine.devices;
}

function refusal(error)
{
    return {status: 409, body: {error, step: 'check', said: []}};
}

// What of a docker line is about devices
function devices_of(line)
{
    return (line.match(/--(device|group-add) \S+/g) || []).join(' ');
}

// The press on the machine's page
async function press(rig, body)
{
    return rig.call('POST', '/api/v1/remotes/vps1/devices/open', body);
}
