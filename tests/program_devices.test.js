require('./kvm_stand_in');
const assert = require('assert');
const card_make = require('./card_make');
const fs = require('fs');
const os = require('os');
const path = require('path');
const program_devices = require('../src/helpers/program_devices');
const program_docker_argv = require('../src/helpers/program_docker_argv');
const test = require('node:test');

const DOCKER = {name: 'docker', rootless: null};
const PODMAN = {name: 'podman', rootless: true};
const PODMAN_OF_ROOT = {name: 'podman', rootless: false};
const NOTES = {container: 'serviceman-notes', service: 'notes', spec: 'aabbccddeeff', dir: '/srv/notes', image: 'docker.io/library/node:26-alpine', user: '1000:1000', port: 8080, command: 'bin/run'};

// The device belongs to a group, and the program runs as an ordinary user: `--device` alone leaves
// it shut
test('a container is given the device with what opens it to an ordinary user', function (t) {
    const gid = String(fs.statSync(kvm_make(t, 0o660)).gid);
    assert.deepStrictEqual(program_devices(['/dev/kvm'], DOCKER), ['--device', '/dev/kvm', '--group-add', gid]);
    assert.deepStrictEqual(program_devices(['/dev/kvm'], undefined), ['--device', '/dev/kvm', '--group-add', gid]);
    assert.deepStrictEqual(program_devices(['/dev/kvm'], PODMAN_OF_ROOT), ['--device', '/dev/kvm', '--group-add', gid]);
    assert.deepStrictEqual(program_devices(['/dev/kvm'], PODMAN), ['--device', '/dev/kvm', '--group-add', 'keep-groups']);

    const line = program_docker_argv(Object.assign({devices: ['/dev/kvm'], engine: DOCKER}, NOTES));
    assert.strictEqual(line.join(' ').replace(/^.* --env HOME=\/app /, ''), `--device /dev/kvm --group-add ${gid} --publish 127.0.0.1::8080 docker.io/library/node:26-alpine /bin/sh -c bin/run`);
});

test('a program that is given none has the line it always had, whatever the machine has', function (t) {
    kvm_make(t, 0o660);
    for (const devices of [undefined, null, []]) {
        assert.deepStrictEqual(program_docker_argv(Object.assign({devices, engine: DOCKER}, NOTES)), program_docker_argv(Object.assign({engine: DOCKER}, NOTES)));
    }
    assert.ok((program_docker_argv(Object.assign({engine: PODMAN}, NOTES)).join(' ').includes('--group-add') === false));
});

test('a machine that lost the device since is said in words, not in the system\'s', function (t) {
    fs.rmSync(kvm_make(t, 0o660));
    assert.throws(() => program_devices(['/dev/kvm'], DOCKER), {message: 'this machine has no /dev/kvm'});
});

// Under docker the group is given to the program, so what it may is enough; under a rootless podman
// the program has what the agent's user has, and no more
test('a device is open where a program could open it, closed where not, and no key where there is none', function (t) {
    const file = kvm_make(t, 0o660);
    const cases = [
        [0o660, 'open', 'open'],
        [0o666, 'open', 'open'],
        // The user's own, as the rule on the machine's page makes it
        [0o600, 'open', 'open'],
        // Its group's, and not of whoever runs the agent
        [0o060, 'open', 'closed'],
        // To be read alone is not open
        [0o440, 'closed', 'closed'],
        [0o000, 'closed', 'closed'],
    ];
    for (const [mode, docker, podman] of cases) {
        fs.chmodSync(file, mode);
        const said = [DOCKER, null, PODMAN_OF_ROOT, PODMAN].map(program_devices.here);
        assert.deepStrictEqual(said, [docker, docker, docker, podman].map(v => ({'/dev/kvm': v, gpu: 'none'})), mode.toString(8));
    }
    fs.rmSync(file);
    assert.deepStrictEqual([DOCKER, PODMAN].map(program_devices.here), [{gpu: 'none'}, {gpu: 'none'}]);
});

// Who may compute on a card is judged as who may open /dev/kvm, and it is said on every machine
test('a video card is open, closed or none, by its nodes and who may read and write them', function (t) {
    const cases = [
        [{}, null, 'none', 'none'],
        [{renderD128: {driver: 'amdgpu', mode: 0o660}}, null, 'open', 'open'],
        [{renderD128: {driver: 'i915', mode: 0o060}}, null, 'open', 'closed'],
        [{renderD128: {driver: 'amdgpu', mode: 0o440}}, null, 'closed', 'closed'],
        // One card that opens is a card, whatever the other does
        [{renderD128: {driver: 'i915', mode: 0o000}, renderD129: {driver: 'amdgpu', mode: 0o660}}, null, 'open', 'open'],
        // ROCm's own, closed beside an open card, leaves it open; open beside a closed one, it is no card
        [{renderD128: {driver: 'amdgpu', mode: 0o666}}, 0o000, 'open', 'open'],
        [{renderD128: {driver: 'amdgpu', mode: 0o000}}, 0o666, 'closed', 'closed'],
        [{}, 0o666, 'none', 'none'],
    ];
    for (const [cards, kfd, docker, podman] of cases) {
        process.env.SERVICEMAN_TEST_CARD = card_dir_make(t, cards, kfd);
        assert.deepStrictEqual([DOCKER, null, PODMAN_OF_ROOT, PODMAN].map(v => program_devices.here(v).gpu), [docker, docker, docker, podman], JSON.stringify([cards, kfd]));
    }
});

// The card of NVIDIA's own driver is given by another name (nvidia_lacks), and the others draw on the
// processor. A node nothing drives has no card behind it: that of the Windows Subsystem for Linux, say
test('a node an app could not compute on is none: of NVIDIA\'s own driver, a virtual machine\'s, or no driver', function (t) {
    for (const driver of ['nvidia', 'virtio-pci', 'virtio_gpu', 'vmwgfx', null]) {
        process.env.SERVICEMAN_TEST_CARD = card_dir_make(t, {renderD128: {driver, mode: 0o666}}, 0o666);
        assert.deepStrictEqual([program_devices.here(PODMAN), program_devices.gpu_nodes_read(PODMAN)], [{gpu: 'none'}, {}], String(driver));
        process.env.SERVICEMAN_TEST_CARD = card_dir_make(t, {renderD128: {driver, mode: 0o666}, renderD129: {driver: 'nouveau', mode: 0o666}});
        assert.deepStrictEqual(program_devices.gpu_nodes_read(PODMAN), {'/dev/dri/renderD129': 'open'}, `${driver} beside another`);
    }
});

// The agent asks this with every beat, and opening a card that sleeps wakes it
test('a card is never opened to see whether it opens', function (t) {
    const before = fs.openSync;
    t.after(function () {
        fs.openSync = before;
    });
    process.env.SERVICEMAN_TEST_CARD = card_dir_make(t, {renderD128: {driver: 'amdgpu', mode: 0o660}}, 0o660);
    const opened = [];
    fs.openSync = function (file, ...rest) {
        opened.push(file);
        return before.call(fs, file, ...rest);
    };
    assert.deepStrictEqual(program_devices.here(PODMAN), {gpu: 'open'});
    assert.deepStrictEqual(program_devices.gpu_nodes_read(PODMAN), {'/dev/dri/renderD128': 'open', '/dev/kfd': 'open'});
    assert.deepStrictEqual(opened, ['/dev/kvm']);
});

test('a container is given the nodes of a card that are open, the screen\'s never, and /dev/kfd only beside a card', function () {
    const nodes = {'/dev/dri/renderD128': 'open', '/dev/dri/renderD129': 'closed', '/dev/kfd': 'open'};
    assert.deepStrictEqual(program_devices.nodes_of(['/dev/kvm', 'gpu'], nodes), ['/dev/kvm', '/dev/dri/renderD128', '/dev/kfd']);
    assert.deepStrictEqual(program_devices.nodes_of(['/dev/kvm'], nodes), ['/dev/kvm']);
    assert.deepStrictEqual(program_devices.nodes_of(['gpu'], {'/dev/dri/renderD128': 'closed', '/dev/kfd': 'open'}), []);

    // No card, and an agent from before it
    assert.deepStrictEqual([{}, null, undefined].map(v => program_devices.nodes_of(['gpu', '/dev/kvm'], v)), [['/dev/kvm'], ['/dev/kvm'], ['/dev/kvm']]);
});

// A card that came on a dock went with it, and podman makes nothing with a device that is not there
test('the line of a container names a card\'s nodes as it does /dev/kvm, and leaves out one that went', function (t) {
    process.env.SERVICEMAN_TEST_CARD = card_dir_make(t, {renderD128: {driver: 'amdgpu', mode: 0o660}}, 0o660);
    const gid = String(fs.statSync('/dev/kfd').gid);
    const nodes = ['/dev/dri/renderD128', '/dev/dri/renderD129', '/dev/kfd'];
    assert.deepStrictEqual(program_devices(nodes, DOCKER), ['--device', '/dev/dri/renderD128', '--device', '/dev/kfd', '--group-add', gid]);
    assert.deepStrictEqual(program_devices(nodes, PODMAN), ['--device', '/dev/dri/renderD128', '--device', '/dev/kfd', '--group-add', 'keep-groups']);
    assert.deepStrictEqual(program_devices(['/dev/dri/renderD129'], PODMAN), [], 'with none left it is the line it is without one');
});

// A folder with a video card in it (card_make)
function card_dir_make(t, cards, kfd)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-card-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    return card_make(dir, cards, kfd);
}

// A file that stands for this machine's /dev/kvm (kvm_stand_in)
function kvm_make(t, mode)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-kvm-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const file = path.join(dir, 'kvm');
    fs.writeFileSync(file, '');
    fs.chmodSync(file, mode);
    process.env.SERVICEMAN_TEST_KVM = file;
    return file;
}
