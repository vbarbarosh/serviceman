const assert = require('assert');
const docker_service_as_made = require('../src/main/src/helpers/docker_service_as_made');
const docker_spec_hash = require('../src/main/src/helpers/docker_spec_hash');
const program_spec_hash = require('../src/main/src/helpers/program_spec_hash');
const test = require('node:test');

const DOCKER = {type: 'docker', image: 'demo/notes', port: 8080, env: {MODE: 'plain'}, volumes: [], network: null, run_args: [], args: []};
const IN_IMAGE = {type: 'shell', image: 'node:26-alpine', port: 8080, env: {MODE: 'plain'}, volumes: [], network: null, command: 'bin/run'};
const ON_MACHINE = {type: 'shell', image: null, command: 'bin/run', argv: undefined, cwd: '/srv/notes', port: 8090, env: {MODE: 'plain'}, databases: [], folders: []};

// A container whose hash changed is destroyed at its next start, and a program whose hash changed is
// not woken by its machine's door: a new version of serviceman changes none of them by itself
test('the definition of a service that has no variables kept has the hash it always had', function () {
    assert.deepStrictEqual([docker_spec_hash(DOCKER), docker_spec_hash(IN_IMAGE), program_spec_hash(ON_MACHINE)], ['006e2400ffca', 'f90366e848a6', '5ecffbb709b9']);
});

// The hashes above are those of services that say nothing of a device; an empty list is as little
test('a program given a device has another container, and no other container is made anew for it', function () {
    assert.deepStrictEqual([docker_spec_hash({...DOCKER, devices: []}), docker_spec_hash({...IN_IMAGE, devices: []})], ['006e2400ffca', 'f90366e848a6']);
    assert.notStrictEqual(docker_spec_hash({...IN_IMAGE, devices: ['/dev/kvm']}), docker_spec_hash(IN_IMAGE));
});

// The same definition, and the nodes its machine has open: where there is none it is the container it is
// without asking for one, so asking on a machine with no card makes nothing anew
test('a program that asks for the video card has a container of its own for each card it may find', function () {
    function spec_of(devices, gpu_nodes) {
        const remote = {name: 'vps1', state: {resources: {can: [], gpu_nodes}}};
        const app = {service_by_name: {}, state_dir: '/nowhere', remotes: [remote]};
        return docker_spec_hash(docker_service_as_made(app, remote, {...IN_IMAGE, name: 'pictures', databases: [], folders: [], devices}).service);
    }
    const nodes = {'/dev/dri/renderD128': 'open'};
    const plain = spec_of([], nodes);
    assert.deepStrictEqual([{}, {'/dev/dri/renderD128': 'closed', '/dev/kfd': 'open'}, null, undefined].map(v => spec_of(['gpu'], v)), [plain, plain, plain, plain]);
    const specs = [nodes, {'/dev/dri/renderD129': 'open'}, {...nodes, '/dev/kfd': 'open'}].map(v => spec_of(['gpu'], v));
    assert.strictEqual(new Set(specs.concat([plain])).size, 4);
    assert.strictEqual(spec_of(['gpu'], {...nodes, '/dev/kfd': 'closed'}), specs[0], 'a node that is closed is given to nobody');

    // One given /dev/kvm is labelled as it was before there was a card to ask for
    assert.strictEqual(spec_of(['/dev/kvm'], nodes), 'ababbabc1a15');
});

test('a variable kept for a program in an image is part of what its container is made of', function () {
    const [first, second, renamed] = [{APP_URL: 'https://one.example.com'}, {APP_URL: 'https://two.example.com'}, {API_URL: 'https://one.example.com'}].map(v => docker_spec_hash({...IN_IMAGE, env_kept: v}));
    assert.strictEqual(new Set([docker_spec_hash(IN_IMAGE), first, second, renamed]).size, 4);
    assert.strictEqual(docker_spec_hash({...IN_IMAGE, env_kept: {APP_URL: 'https://one.example.com'}}), first);
});
