const agent_device_open = require('../src/agent/src/agent_device_open');
const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const card_make = require('./card_make');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const fs = require('fs');
const kvm_stand_in = require('./kvm_stand_in');
const net = require('net');
const nvidia_make = require('./nvidia_make');
const os = require('os');
const path = require('path');
const test = require('node:test');

const DEVICES_FILE = path.join(__dirname, '..', 'src', 'helpers', 'program_devices.js');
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

// What an app that computes says of the video card: the nodes it may open, or what it computes on with none
const PROGRAM_CARD = `#!/usr/bin/env node
const fs = require('fs');
function opens(node)
{
    try {
        fs.accessSync(node, fs.constants.R_OK | fs.constants.W_OK);
        return true;
    }
    catch {
        return false;
    }
}
require('http').createServer(function (req, res) {
    res.end(['/dev/dri/card0', '/dev/dri/renderD128', '/dev/dri/renderD129', '/dev/kfd'].filter(opens).join(' ') || 'the processor');
}).listen(Number(process.env.PORT), '0.0.0.0');
`;
const FILES_CARD = [app_folder_rig.file('bin/run', PROGRAM_CARD, 0o755)];
const AMD = {renderD128: {driver: 'amdgpu', mode: 0o660}};

// The same of an NVIDIA card: its nodes and the driver's library
const FILES_NVIDIA = [app_folder_rig.file('bin/run', PROGRAM_CARD.replace('[\'/dev/dri/card0\'', '[\'/dev/nvidia0\', \'/usr/lib/x86_64-linux-gnu/libcuda.so.550.54.14\''), 0o755)];
const NVIDIA = 'nvidia.com/gpu=all';
const NVIDIA_SEEN = '/dev/nvidia0 /usr/lib/x86_64-linux-gnu/libcuda.so.550.54.14';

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

    // /dev/kvm is read for a new app alone, as its image is: neither what the address asks for nor
    // what it leaves out changes one that is there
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
        'gpu,/dev/dri/card0': '/dev/dri/card0',
        '/dev/dri/renderD128': '/dev/dri/renderD128',
        '/dev/kfd': '/dev/kfd',
        'GPU': 'GPU',
    };
    for (const devices of Object.keys(refused)) {
        const answer = await rig.put('phone', [], {devices}, token);
        assert.deepStrictEqual(answer, {status: 400, body: {error: `an app is given /dev/kvm or gpu of its machine and no other device, not ${JSON.stringify(refused[devices])}`, step: 'check', said: []}}, devices);
    }

    // Named twice in the address, the second is looked at as the first is
    const twice = await rig.call('PUT', `${rig.path_of('phone', {devices: '/dev/kvm'})}&devices=/dev/mem`, Buffer.from('zip'), token);
    assert.deepStrictEqual([twice.status, twice.body.step, twice.body.error], [400, 'check', 'an app is given /dev/kvm or gpu of its machine and no other device, not "/dev/mem"']);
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
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'closed', gpu: 'none'});
    assert.deepStrictEqual(await rig.put('phone', [], {devices: '/dev/kvm'}), refusal(`vps1 keeps /dev/kvm closed to ${USER}, who runs its agent: the page of vps1 opens it, or says how`));

    // A video card beside it is asked for and never why
    assert.deepStrictEqual(await rig.put('phone', [], {devices: 'gpu,/dev/kvm'}), refusal(`vps1 keeps /dev/kvm closed to ${USER}, who runs its agent: the page of vps1 opens it, or says how`));

    fs.rmSync(file);
    assert.deepStrictEqual(await rig.put('phone', [], {devices: '/dev/kvm'}), refusal('vps1 has no /dev/kvm'));
    await rig.until(async () => ((await devices_in_status(rig))['/dev/kvm'] === undefined), 'the machine says it has none');

    // An agent from before this says nothing of its devices, asked again or not
    agent.kill('SIGKILL');
    await rig.until(() => (vps1.state.phase !== 'online'), 'vps1 is gone');
    await rig.machine_start('vps1', agent_env_of({}, agent_before(rig)));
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
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'closed', gpu: 'none'});
    fs.chmodSync(file, 0o660);
    await rig.until(async () => ((await devices_in_status(rig))['/dev/kvm'] === 'open'), 'opened by hand, the status says so');
    fs.chmodSync(file, 0o000);
    await rig.until(async () => ((await devices_in_status(rig))['/dev/kvm'] === 'closed'), 'closed by hand, the status says so');

    assert.deepStrictEqual(await press(rig, {device: '/dev/sda'}), {status: 400, body: {error: 'device is /dev/kvm or gpu: an app is given no other'}});
    assert.deepStrictEqual(await press(rig, {device: ['/dev/kvm']}), {status: 400, body: {error: 'device is /dev/kvm or gpu: an app is given no other'}});
    assert.deepStrictEqual(await rig.call('POST', '/api/v1/remotes/vps9/devices/open', {device: '/dev/kvm'}), {status: 404, body: {error: 'no remote named "vps9"'}});
    assert.deepStrictEqual(await rig.call('POST', '/api/v1/remotes/vps2/devices/open', {device: '/dev/kvm'}), {status: 409, body: {error: 'vps2 is not connected'}});

    // A token that may put apps there may ask for the device, and not open it
    const refused = await rig.call('POST', '/api/v1/remotes/vps1/devices/open', {device: '/dev/kvm'}, await rig.token_make('an agent'));
    assert.strictEqual(refused.status, 403, JSON.stringify(refused.body));
    assert.deepStrictEqual(root.asked, []);

    assert.deepStrictEqual(await press(rig, {device: '/dev/kvm', user: 'root'}), {status: 200, body: {remote: 'vps1', devices: {'/dev/kvm': 'open', gpu: 'none'}}});
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'open', gpu: 'none'}, 'the page shows it with the answer');
    assert.deepStrictEqual(root.asked, [{device: '/dev/kvm'}], 'the root half is told the device alone: whose agent it serves is its own to know');
    assert.strictEqual((await rig.put('phone', FILES, {devices: '/dev/kvm'})).status, 201);
    assert.deepStrictEqual(await rig.page_of('phone'), [200, 'open']);
    assert.ok(rig.app.log_lines.some(v => v.includes('[device_opened] remote=vps1 device=/dev/kvm')));
});

test('a press where no root half is there, or an agent from before, says what to do', async function (t) {
    const {rig} = await machine_make(t, 0o000, {SERVICEMAN_STATS_MS: '600000'});
    const {resources} = rig.app.remote_by_name.vps1.state;
    assert.deepStrictEqual(await press(rig, {device: '/dev/kvm'}), {status: 502, body: {error: 'remote vps1: a click opens a device only through the root agent, and this machine has none; its page says how to install it, or how it is done by hand'}});
    assert.deepStrictEqual(await devices_in_status(rig), {'/dev/kvm': 'closed', gpu: 'none'});

    // An agent that opens /dev/kvm may be from before the video card
    const {gpu_nodes} = resources;
    delete resources.gpu_nodes;
    assert.deepStrictEqual(await press(rig, {device: 'gpu'}), {status: 400, body: {error: 'the agent on vps1 is from before opening a device; it is asked to update, and can once it has'}});
    resources.gpu_nodes = gpu_nodes;
    resources.can = resources.can.filter(v => (v !== 'device_open'));
    for (const device of ['/dev/kvm', 'gpu']) {
        assert.deepStrictEqual(await press(rig, {device}), {status: 400, body: {error: 'the agent on vps1 is from before opening a device; it is asked to update, and can once it has'}});
    }
});

// What the machine's page shows of a card is in the status too, and every node that is open is given
test('an app that asks for the video card is given each of its nodes that is open, and the one beside it none', async function (t) {
    const {rig, card} = await card_machine_make(t, AMD, 0o660);
    assert.deepStrictEqual(await devices_in_status(rig), {gpu: 'open'});
    assert.deepStrictEqual(await gpu_nodes_in_status(rig), {'/dev/dri/renderD128': 'open', '/dev/kfd': 'open'});
    const pictures = await rig.put('pictures', FILES_CARD, {devices: 'gpu'});
    assert.deepStrictEqual([pictures.status, pictures.body.devices], [201, ['gpu']], JSON.stringify(pictures.body));
    const plain = await rig.put('plain', FILES_CARD);
    assert.deepStrictEqual([plain.status, plain.body.devices], [201, []], JSON.stringify(plain.body));
    assert.deepStrictEqual([await rig.page_of('pictures'), await rig.page_of('plain')], [[200, '/dev/dri/renderD128 /dev/kfd'], [200, 'the processor']]);
    assert.deepStrictEqual(rig.config_kept().services.map(v => v.devices), [['gpu'], undefined]);
    const gid = String(fs.statSync(path.join(card, 'dev/kfd')).gid);
    assert.deepStrictEqual(devices_of_runs(rig), [`--device /dev/dri/renderD128 --device /dev/kfd --group-add ${gid}`, '']);
    assert.ok(rig.app.log_lines.some(v => v.includes('[docker_run] service=pictures') && v.includes('devices=["/dev/dri/renderD128","/dev/kfd"]')), 'the log says what it was given');

    // Its next version keeps it, and ROCm's node closed by then is not given
    fs.chmodSync(path.join(card, 'dev/kfd'), 0o000);
    const next = await rig.put('pictures', FILES_CARD);
    assert.deepStrictEqual([next.status, next.body.devices, await rig.page_of('pictures')], [200, ['gpu'], [200, '/dev/dri/renderD128']]);
    assert.deepStrictEqual([await devices_in_status(rig), await gpu_nodes_in_status(rig)], [{gpu: 'open'}, {'/dev/dri/renderD128': 'open', '/dev/kfd': 'closed'}]);
});

// An app made with none, before it had a use for one say, learns to compute on a card
test('a new version that asks for the video card gives it to an app that has none, and no version takes it away', async function (t) {
    const {rig, card} = await card_machine_make(t, AMD);
    assert.strictEqual((await rig.put('pictures', FILES_CARD)).status, 201);
    assert.deepStrictEqual(await rig.page_of('pictures'), [200, 'the processor']);
    const before = rig.config_kept().services[0];
    const given = `run --device /dev/dri/renderD128 --group-add ${fs.statSync(path.join(card, 'dev/dri/renderD128')).gid}`;
    assert.deepStrictEqual(await version_put(rig, 'pictures', {devices: 'gpu'}), [200, ['gpu'], '/dev/dri/renderD128', [given]]);
    assert.deepStrictEqual(rig.config_kept().services, [Object.assign({}, before, {devices: ['gpu']})]);
    assert.deepStrictEqual(await version_put(rig, 'pictures', {}), [200, ['gpu'], '/dev/dri/renderD128', ['start']]);
    assert.deepStrictEqual(await version_put(rig, 'pictures', {devices: 'gpu'}), [200, ['gpu'], '/dev/dri/renderD128', ['start']]);
    assert.strictEqual(rig.app.log_lines.filter(v => v.includes('[service_gpu_given] service=pictures')).length, 1);

    // Of the rest it names nothing is read, and a save of another app finds this one as it was
    assert.strictEqual((await rig.put('plain', FILES_CARD)).status, 201);
    assert.deepStrictEqual(await version_put(rig, 'plain', {devices: '/dev/kvm,gpu,/dev/sda'}), [200, ['gpu'], '/dev/dri/renderD128', [given]]);
    assert.deepStrictEqual(rig.app.log_lines.filter(v => v.includes('[config_change]')).map(v => v.replace(/^.*change=/, '')), ['"pictures: new service"', '"plain: new service"']);
    assert.strictEqual(rig.app.service_by_name.pictures.state.instances[0].phase, 'running');

    // On a machine with none it is a wish as a new app's is: the container is the one it had
    card_make(card, {});
    assert.strictEqual((await rig.put('later', FILES_CARD)).status, 201);
    assert.deepStrictEqual(await version_put(rig, 'later', {devices: 'gpu'}), [200, ['gpu'], 'the processor', ['start']]);
});

// As its page saves it. Beside /dev/kvm the devices left say nothing of a card: one was taken off, or
// there never was one
test('the video card taken off an app by hand stays off whatever its versions ask for, beside /dev/kvm too, until the tick is back', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const card = card_make(path.join(rig.dir, 'card'), AMD);
    const kvm = path.join(rig.dir, 'kvm');
    fs.writeFileSync(kvm, '', {mode: 0o660});
    await rig.machine_start('vps1', Object.assign({SERVICEMAN_STATS_MS: '200'}, kvm_stand_in(kvm, card)));
    async function asked(name) {
        const answer = await rig.put(name, FILES_CARD, {devices: '/dev/kvm,gpu'});
        const entry = rig.config_kept().services.find(v => (v.name === name));
        return [answer.status, answer.body.devices, entry.devices, entry.gpu, (await rig.page_of(name))[1]];
    }

    assert.strictEqual((await rig.put('phone', FILES_CARD, {devices: '/dev/kvm'})).status, 201);
    assert.deepStrictEqual(await asked('phone'), [200, ['/dev/kvm', 'gpu'], ['/dev/kvm', 'gpu'], undefined, '/dev/dri/renderD128'], 'it never had one');
    await ticks_save(rig, 'phone', ['/dev/kvm']);
    assert.deepStrictEqual(await asked('phone'), [200, ['/dev/kvm'], ['/dev/kvm'], false, 'the processor']);
    await ticks_save(rig, 'phone', ['/dev/kvm', 'gpu']);
    assert.deepStrictEqual(await asked('phone'), [200, ['/dev/kvm', 'gpu'], ['/dev/kvm', 'gpu'], undefined, '/dev/dri/renderD128']);

    assert.strictEqual((await rig.put('pictures', FILES_CARD, {devices: 'gpu'})).status, 201);
    await ticks_save(rig, 'pictures', []);
    assert.deepStrictEqual(await asked('pictures'), [200, [], undefined, false, 'the processor']);
    assert.deepStrictEqual(await asked('pictures'), [200, [], undefined, false, 'the processor'], 'nor does the one after');
    assert.strictEqual(rig.app.log_lines.some(v => v.includes('[service_gpu_error]')), false, 'left off as it was told, which is no error');
});

// The version before never asked for it, and may not start with it either
test('a new version that asks for the video card and does not start leaves its app with none', async function (t) {
    const {rig} = await card_machine_make(t, AMD);
    const ends = [app_folder_rig.file('bin/run', '#!/bin/sh\necho this card has no memory for the model\nexit 3\n', 0o755)];
    const fails = [app_folder_rig.file('bin/configure', '#!/bin/sh\nexit 4\n', 0o755)].concat(FILES_CARD);
    assert.strictEqual((await rig.put('pictures', FILES_CARD)).status, 201);
    const before = rig.config_kept();
    for (const [files, step, runs] of [[fails, 'configure', 0], [ends, 'start', 2]]) {
        const made = devices_of_runs(rig).length;
        const failed = await rig.put('pictures', files, {devices: 'gpu'});
        assert.deepStrictEqual([failed.status, failed.body.step, failed.body.kept], [502, step, 'old'], JSON.stringify(failed.body));
        assert.deepStrictEqual([rig.config_kept(), await rig.page_of('pictures')], [before, [200, 'the processor']]);
        assert.deepStrictEqual(devices_of_runs(rig).slice(made).map(v => v.includes('renderD128')), [true, false].slice(0, runs));
    }
    assert.deepStrictEqual(rig.app.log_lines.filter(v => v.includes('[service_gpu_')).map(v => v.replace(/^.*\[(service_gpu_\w+)\]/, '$1')), ['service_gpu_given service=pictures', 'service_gpu_taken_back service=pictures']);

    // Put right, the next one has it
    assert.deepStrictEqual((await version_put(rig, 'pictures', {devices: 'gpu'})).slice(0, 3), [200, ['gpu'], '/dev/dri/renderD128']);
});

test('a config that cannot be written is no reason to refuse a version that asks for the video card', async function (t) {
    const {rig} = await card_machine_make(t, AMD);
    const file = path.join(rig.dir, 'serviceman.json');
    assert.strictEqual((await rig.put('pictures', FILES_CARD)).status, 201);
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, '{"services": [');
    assert.deepStrictEqual(await version_put(rig, 'pictures', {devices: 'gpu'}), [200, [], 'the processor', ['start']]);
    assert.ok(rig.app.log_lines.some(v => v.includes('[service_gpu_error] service=pictures reason=')));
    assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"services": [', 'what a person is writing there stays');
    fs.writeFileSync(file, text);
    assert.deepStrictEqual((await version_put(rig, 'pictures', {devices: 'gpu'})).slice(0, 3), [200, ['gpu'], '/dev/dri/renderD128']);
});

// The card is a wish: what computes on one computes on the processor without it
test('no machine refuses an app for a video card: none there, a closed one, or an agent from before it', async function (t) {
    const {rig, card, agent} = await card_machine_make(t, {});
    async function put_and_see(name) {
        const made = await rig.put(name, FILES_CARD, {devices: 'gpu'});
        return [made.status, made.body.devices, await rig.page_of(name)];
    }
    assert.deepStrictEqual(await put_and_see('none'), [201, ['gpu'], [200, 'the processor']]);
    card_make(card, {renderD128: {driver: 'amdgpu', mode: 0o000}}, 0o660);
    assert.deepStrictEqual(await put_and_see('closed'), [201, ['gpu'], [200, 'the processor']]);
    card_make(card, {renderD128: {driver: 'nvidia', mode: 0o666}});
    assert.deepStrictEqual(await put_and_see('another'), [201, ['gpu'], [200, 'the processor']]);

    // An agent from before it opens /dev/kvm and knows of no card; one from before both says nothing
    let running = agent;
    card_make(card, AMD, 0o660);
    for (const [name, says] of [['before-card', '() => ({})'], ['before-both', '() => undefined']]) {
        running.kill('SIGKILL');
        await rig.until(() => (rig.app.remote_by_name.vps1.state.phase !== 'online'), 'vps1 is gone');
        running = await rig.machine_start('vps1', agent_env_of(kvm_stand_in('/nowhere/kvm', card), agent_before(rig, says)));
        assert.strictEqual(await gpu_nodes_in_status(rig), null);
        assert.deepStrictEqual(await put_and_see(name), [201, ['gpu'], [200, 'the processor']]);
    }
    assert.deepStrictEqual(devices_of_runs(rig), ['', '', '', '', '']);
});

// Looked up as the app starts, and not as of the last beat: here none comes
test('a card that came or went makes another container at the next start, and one that stayed the same', async function (t) {
    const {rig, card} = await card_machine_make(t, {}, null, {SERVICEMAN_STATS_MS: '600000'});
    async function see() {
        const answer = await rig.page_of('pictures');
        assert.strictEqual((await rig.call('POST', '/api/v1/services/pictures/stop')).status, 202);
        await rig.until(() => rig.app.service_by_name.pictures.state.instances.every(v => (v.phase === 'stopped')), 'pictures is stopped');
        return [answer[1], devices_of_runs(rig).length];
    }
    assert.strictEqual((await rig.put('pictures', FILES_CARD, {devices: 'gpu'})).status, 201);
    assert.deepStrictEqual(await see(), ['the processor', 1]);
    assert.deepStrictEqual(await see(), ['the processor', 1], 'no card then and now: the container it had');
    card_make(card, AMD);
    assert.deepStrictEqual(await see(), ['/dev/dri/renderD128', 2]);
    assert.deepStrictEqual(await see(), ['/dev/dri/renderD128', 2]);
    card_make(card, {renderD129: {driver: 'i915', mode: 0o660}});
    assert.deepStrictEqual(await see(), ['/dev/dri/renderD129', 3], 'another number after a restart of the machine');
    card_make(card, {});
    assert.deepStrictEqual(await see(), ['the processor', 4], 'and no start fails for one that went');
});

// The name podman and docker have for all of NVIDIA's cards goes where a node goes, and brings the nodes
// and the library
test('an app that asks for the video card is given NVIDIA\'s beside the others, and the one beside it none', async function (t) {
    const {rig, card} = await card_machine_make(t, {});
    nvidia_make(card, {renderD128: {driver: 'i915', mode: 0o660}});
    await lacks_said(rig, '');
    assert.deepStrictEqual([await devices_in_status(rig), await gpu_nodes_in_status(rig)], [{gpu: 'open'}, {'/dev/dri/renderD128': 'open', [NVIDIA]: 'open'}]);
    assert.strictEqual((await rig.put('pictures', FILES_NVIDIA, {devices: 'gpu'})).status, 201);
    assert.strictEqual((await rig.put('plain', FILES_NVIDIA)).status, 201);
    assert.deepStrictEqual([await rig.page_of('pictures'), await rig.page_of('plain')], [[200, `${NVIDIA_SEEN} /dev/dri/renderD128`], [200, 'the processor']]);
    const gid = String(fs.statSync(path.join(card, 'dev/dri/renderD128')).gid);
    assert.deepStrictEqual(devices_of_runs(rig), [`--device /dev/dri/renderD128 --device ${NVIDIA} --group-add ${gid}`, '']);

    // Alone it has no group to ask for
    nvidia_make(card);
    await rig.until(async () => (Object.keys(await gpu_nodes_in_status(rig)).length === 1), 'the other card went');
    assert.strictEqual((await rig.put('alone', FILES_NVIDIA, {devices: 'gpu'})).status, 201);
    assert.deepStrictEqual([await rig.page_of('alone'), devices_of_runs(rig).pop()], [[200, NVIDIA_SEEN], `--device ${NVIDIA}`]);
});

// The app's own start looks the card up, so none is made with a file that would not start it
test('an NVIDIA card that opens, closes, comes or goes makes another container at the next start, and no start fails', async function (t) {
    const {rig, card} = await card_machine_make(t, {}, null, {SERVICEMAN_STATS_MS: '600000'});
    async function see() {
        const answer = await rig.page_of('pictures');
        assert.strictEqual((await rig.call('POST', '/api/v1/services/pictures/stop')).status, 202);
        await rig.until(() => rig.app.service_by_name.pictures.state.instances.every(v => (v.phase === 'stopped')), 'pictures is stopped');
        return [answer[1], devices_of_runs(rig).length];
    }
    nvidia_make(card, {}, {files: {}});
    assert.strictEqual((await rig.put('pictures', FILES_NVIDIA, {devices: 'gpu'})).status, 201);
    assert.deepStrictEqual(await see(), ['the processor', 1], 'no toolkit');
    const entry = rig.config_kept();
    nvidia_make(card);
    assert.deepStrictEqual(await see(), [NVIDIA_SEEN, 2], 'the toolkit wrote its file');
    assert.deepStrictEqual([devices_of_runs(rig), rig.config_kept()], [['', `--device ${NVIDIA}`], entry], 'the same app, with no new version of it');
    assert.deepStrictEqual(await see(), [NVIDIA_SEEN, 2], 'the same: the container it had');

    // The driver was updated under it: its file names a library that is gone
    fs.rmSync(path.join(card, 'usr/lib/x86_64-linux-gnu/libcuda.so.550.54.14'));
    assert.deepStrictEqual(await see(), ['the processor', 3]);
    nvidia_make(card, AMD);
    assert.deepStrictEqual(await see(), [`${NVIDIA_SEEN} /dev/dri/renderD128`, 4]);
    nvidia_make(card, AMD, {files: {'/etc/cdi/nvidia.yaml': nvidia_make.cdi_text('535.01.02')}});
    assert.deepStrictEqual(await see(), ['/dev/dri/renderD128', 5], 'a file for another driver');
    card_make(card, {});
    assert.deepStrictEqual(await see(), ['the processor', 6], 'the card went');
});

// By the folders docker says it reads: it knows of none, is told to read none, or reads another than the
// toolkit wrote to
test('what an NVIDIA card lacks is in the status, and an app that asks for it runs on the processor', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const card = nvidia_make(path.join(rig.dir, 'card'));
    for (const [dirs, lacks] of [['before', 'engine'], ['[]', 'cdi'], ['["/etc/cdi"]', 'toolkit']]) {
        const agent = await rig.machine_start('vps1', Object.assign({SERVICEMAN_STATS_MS: '200', SERVICEMAN_TEST_CDI_DIRS: dirs}, kvm_stand_in('/nowhere/kvm', card)));
        await lacks_said(rig, lacks);
        assert.deepStrictEqual([await devices_in_status(rig), await gpu_nodes_in_status(rig)], [{gpu: 'closed'}, {[NVIDIA]: 'closed'}]);
        assert.strictEqual((await rig.put(lacks, FILES_NVIDIA, {devices: 'gpu'})).status, 201);
        assert.deepStrictEqual([await rig.page_of(lacks), devices_of_runs(rig).pop()], [[200, 'the processor'], '']);
        agent.kill('SIGKILL');
        await rig.until(() => (rig.app.remote_by_name.vps1.state.phase !== 'online'), 'vps1 is gone');
    }
});

// A look that fails is no reason either: the app is given the card as its machine said it last
test('an app starts where its machine cannot look its card up', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const card = card_make(path.join(rig.dir, 'card'), AMD);
    const broken = path.join(rig.dir, 'broken');
    const file = path.join(rig.dir, 'agent_broken.js');
    fs.writeFileSync(file, `const devices = require(${JSON.stringify(DEVICES_FILE)});\nconst real = devices.gpu_nodes_read;\ndevices.gpu_nodes_read = function (engine) {\n    if (require('fs').existsSync(${JSON.stringify(broken)})) {\n        throw new Error('the card does not say');\n    }\n    return real(engine);\n};\n`);
    await rig.machine_start('vps1', agent_env_of(Object.assign({SERVICEMAN_STATS_MS: '600000'}, kvm_stand_in('/nowhere/kvm', card)), file));
    fs.writeFileSync(broken, '');
    assert.strictEqual((await rig.put('pictures', FILES_CARD, {devices: 'gpu'})).status, 201);
    assert.deepStrictEqual(await rig.page_of('pictures'), [200, '/dev/dri/renderD128']);
    assert.ok(rig.app.log_lines.some(v => v.includes('[remote_gpu_look_error] remote=vps1 reason="remote vps1: the card does not say" then="taken as it was last said"')));
});

// One press for both nodes, and for ROCm's alone beside a card that is open already
test('the press opens the card and ROCm\'s node beside it, and an app has them from its next start', async function (t) {
    const root = await root_make(t);
    const {rig, card} = await card_machine_make(t, {renderD128: {driver: 'amdgpu', mode: 0o000}}, 0o000, {SERVICEMAN_ROOT_SOCKET: root.socket});
    root.card = card;
    assert.deepStrictEqual(await devices_in_status(rig), {gpu: 'closed'});
    assert.strictEqual((await rig.put('pictures', FILES_CARD, {devices: 'gpu'})).status, 201);
    assert.deepStrictEqual(await press(rig, {device: 'gpu'}), {status: 200, body: {remote: 'vps1', devices: {gpu: 'open'}}});
    assert.deepStrictEqual(await gpu_nodes_in_status(rig), {'/dev/dri/renderD128': 'open', '/dev/kfd': 'open'}, 'the page shows it with the answer');
    assert.deepStrictEqual(root.asked, [{device: 'gpu'}]);
    assert.ok(rig.app.log_lines.some(v => v.includes('[device_opened] remote=vps1 device=gpu')));
    assert.deepStrictEqual(await rig.page_of('pictures'), [200, 'the processor'], 'what runs goes on as it is');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/pictures/restart')).status, 202);
    await rig.until(async () => ((await rig.page_of('pictures'))[1] === '/dev/dri/renderD128 /dev/kfd'), 'started again, it has both');

    fs.chmodSync(path.join(card, 'dev/kfd'), 0o000);
    await rig.until(async () => ((await gpu_nodes_in_status(rig))['/dev/kfd'] === 'closed'), 'ROCm\'s closed beside the card');
    assert.deepStrictEqual(await press(rig, {device: 'gpu'}), {status: 200, body: {remote: 'vps1', devices: {gpu: 'open'}}});
    assert.strictEqual((await gpu_nodes_in_status(rig))['/dev/kfd'], 'open');
});

// A press has nothing to do with an NVIDIA card: closed beside one, it stays so
test('the press opens the card beside an NVIDIA one that lacks its toolkit, and is refused where that is alone', async function (t) {
    const root = await root_make(t);
    const {rig, card} = await card_machine_make(t, {}, null, {SERVICEMAN_ROOT_SOCKET: root.socket});
    root.card = card;
    nvidia_make(card, {renderD128: {driver: 'i915', mode: 0o000}}, {files: {}});
    await lacks_said(rig, 'toolkit');
    assert.deepStrictEqual(await press(rig, {device: 'gpu'}), {status: 200, body: {remote: 'vps1', devices: {gpu: 'open'}}});
    assert.deepStrictEqual(await gpu_nodes_in_status(rig), {'/dev/dri/renderD128': 'open', [NVIDIA]: 'closed'});

    nvidia_make(card, {}, {files: {}});
    const alone = await press(rig, {device: 'gpu'});
    assert.deepStrictEqual([alone.status, alone.body.error], [502, 'remote vps1: this machine has no video card for an app']);
});

// The agent updates itself first, and its root half within half a minute after: a press between the two
test('a press for the card with a root half from before it says to ask again', async function (t) {
    const root = await root_make(t);
    const {rig} = await card_machine_make(t, {renderD128: {driver: 'amdgpu', mode: 0o000}}, null, {SERVICEMAN_ROOT_SOCKET: root.socket});
    root.is_before = true;
    assert.deepStrictEqual(await press(rig, {device: 'gpu'}), {status: 502, body: {error: 'remote vps1: the root half on this machine is from before opening a device; it updates itself within half a minute — ask again then'}});
    assert.deepStrictEqual([root.asked, await devices_in_status(rig)], [[], {gpu: 'closed'}]);
});

test('an app moves to a machine with no card for it, told so before, and computes on the processor there', async function (t) {
    const {rig} = await card_machine_make(t, AMD);
    assert.strictEqual((await rig.put('pictures', FILES_CARD, {devices: 'gpu'})).status, 201);
    const there = path.join(rig.dir, 'card_there');
    card_make(there, {renderD128: {driver: 'amdgpu', mode: 0o000}});
    await rig.machine_start('vps2', Object.assign({SERVICEMAN_STATS_MS: '200'}, kvm_stand_in('/nowhere/kvm', there)));
    const closed = await rig.call('GET', '/api/v1/services/pictures/move?to=vps2');
    assert.deepStrictEqual([closed.body.stops, closed.body.warns], [[], ['Video card closed on vps2: runs on the processor']], JSON.stringify(closed.body));
    card_make(there, {});
    await rig.until(() => (rig.app.remote_by_name.vps2.state.resources.devices.gpu === 'none'), 'vps2 says it has none');
    const none = await rig.call('GET', '/api/v1/services/pictures/move?to=vps2');
    assert.deepStrictEqual([none.body.stops, none.body.warns], [[], ['No video card on vps2: runs on the processor']]);

    const moved = await rig.call('POST', '/api/v1/services/pictures/move', {to: 'vps2'});
    assert.strictEqual(moved.status, 200, JSON.stringify(moved.body));
    await rig.until(() => (rig.config_kept().services[0].remote === 'vps2'), 'it is on vps2');
    await rig.until(async () => ((await rig.page_of('pictures'))[1] === 'the processor'), 'it runs there');
    assert.deepStrictEqual(rig.config_kept().services[0].devices, ['gpu']);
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

// The same with a video card: `card` is the folder it is in (card_make), to be made again as another
async function card_machine_make(t, cards, kfd, env)
{
    const rig = await app_folder_rig(t, {}, []);
    const card = card_make(path.join(rig.dir, 'card'), cards, kfd);
    const agent = await rig.machine_start('vps1', Object.assign({SERVICEMAN_STATS_MS: '200'}, kvm_stand_in('/nowhere/kvm', card), env));
    return {rig, card, agent};
}

// The root half of vps1 on a socket of its own: it answers a ping, and opens the device as the real
// one does (agent_device_open), on a machine under a folder whose udevadm opens root.kvm, or under that
// of root.card. With root.is_before it is one that knows of no card
async function root_make(t)
{
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-root-'));
    const out = {socket: path.join(base, 'root.sock'), kvm: null, card: null, is_before: false, asked: []};
    async function job_run(job) {
        if ((job.method === 'gpu_open') && out.is_before) {
            throw new Error('the root agent knows nothing called "gpu_open"');
        }
        if (job.method === 'gpu_open') {
            const {card} = out;
            out.asked.push(job.params);
            udevadm_make(card, 'chmod 600 $(ls -d $base/dev/dri/renderD* $base/dev/kfd 2> /dev/null)');
            return await agent_device_open({security_root_dir: card}, USER, job.params);
        }
        if (job.method === 'device_open') {
            out.asked.push(job.params);
            fs.rmSync(path.join(base, 'dev'), {recursive: true, force: true});
            fs.mkdirSync(path.join(base, 'dev'));
            fs.symlinkSync(out.kvm, path.join(base, 'dev', 'kvm'));
            return await agent_device_open({security_root_dir: base}, USER, job.params);
        }
        return {};
    }
    const server = net.createServer(function (socket) {
        socket.once('data', async function (chunk) {
            const answer = await job_run(JSON.parse(chunk.toString('utf8'))).then(v => ({ok: true, value: v}), e => ({ok: false, error: e.message}));
            socket.end(`${JSON.stringify(Object.assign({type: 'reply'}, answer))}\n`);
        });
        socket.on('error', () => null);
    });
    udevadm_make(base, 'chmod 600 $base/dev/kvm');
    await new Promise(v => server.listen(out.socket, v));
    t.after(function () {
        server.close();
        fs.rmSync(base, {recursive: true, force: true});
    });
    return out;
}

// The udevadm of a machine under a folder, `opens` what it does once it has the rule
function udevadm_make(base, opens)
{
    fs.mkdirSync(path.join(base, 'usr', 'bin'), {recursive: true});
    fs.writeFileSync(path.join(base, 'usr', 'bin', 'udevadm'), `#!/bin/sh\nbase=${base}\nif [ "$1" = trigger ] && grep -q 'OWNER="${USER}"' $base/etc/udev/rules.d/*.rules; then ${opens}; fi\n`, {mode: 0o755});
}

// A file that makes an agent one from before devices, loaded before it: nothing it says names them, or
// with `says` one from before the video card alone
function agent_before(rig, says = '() => undefined')
{
    const file = path.join(rig.dir, 'agent_before.js');
    fs.writeFileSync(file, `const devices = require(${JSON.stringify(DEVICES_FILE)});\ndevices.here = ${says};\ndevices.gpu_nodes_read = () => undefined;\n`);
    return file;
}

// What an agent's process is given to load that file too, before it begins
function agent_env_of(env, file)
{
    return Object.assign({}, env, {NODE_OPTIONS: `${env.NODE_OPTIONS || ''} --require ${file}`});
}

async function devices_in_status(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => (v.name === 'vps1')).machine.devices;
}

// The machine says so of its NVIDIA card, with the next beat
async function lacks_said(rig, lacks)
{
    await rig.until(async () => ((await rig.call('GET', '/api/v1/status')).body.remotes.find(v => (v.name === 'vps1')).machine.nvidia_lacks === lacks), `vps1 says "${lacks}" of its card`);
}

async function gpu_nodes_in_status(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => (v.name === 'vps1')).machine.gpu_nodes;
}

function refusal(error)
{
    return {status: 409, body: {error, step: 'check', said: []}};
}

// What each container made so far was given, in their order
function devices_of_runs(rig)
{
    return rig.docker_commands().filter(v => v.startsWith('run -d ')).map(devices_of);
}

// A new version of an app, and what came of it: the answer's status and devices, what the app computes
// on, and how docker started it, 'start' for the container it had or 'run' with what a new one was given
async function version_put(rig, name, given)
{
    const before = rig.docker_commands().length;
    const answer = await rig.put(name, FILES_CARD, given);
    const started = rig.docker_commands().slice(before).filter(v => /^(run -d|start) /.test(v));
    return [answer.status, answer.body.devices, (await rig.page_of(name))[1], started.map(v => (v.startsWith('start ') ? 'start' : `run ${devices_of(v)}`))];
}

// The ticks of an app's Settings as a person leaves them, saved as its page saves them
async function ticks_save(rig, name, devices)
{
    const original = rig.config_kept().services.find(v => (v.name === name));
    const form = component_drive(await component_from_file('service_form.js', 'service_form'), {original, defaults: {}, names: [], remotes: [], tied: [], stands: 'served', start: ''});
    form.draft.devices = devices;
    const saved = await rig.call('PUT', `/api/v1/services/${name}`, {service: form.entry_of(form.m)});
    assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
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
