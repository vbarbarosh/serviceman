require('./kvm_stand_in');
const assert = require('assert');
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
        assert.deepStrictEqual(said, [docker, docker, docker, podman].map(v => ({'/dev/kvm': v})), mode.toString(8));
    }
    fs.rmSync(file);
    assert.deepStrictEqual([DOCKER, PODMAN].map(program_devices.here), [{}, {}]);
});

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
