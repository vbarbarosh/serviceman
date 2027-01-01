const agent_cdi_dirs = require('../src/agent/src/agent_cdi_dirs');
const assert = require('assert');
const card_make = require('./card_make');
const fs = require('fs');
const nvidia_lacks = require('../src/helpers/nvidia_lacks');
const nvidia_make = require('./nvidia_make');
const os = require('os');
const path = require('path');
const program_devices = require('../src/helpers/program_devices');
const test = require('node:test');

const BOTH = ['/etc/cdi', '/var/run/cdi'];
const DOCKER = {name: 'docker', rootless: null, cdi_dirs: BOTH};
const DOCKER_OFF = {name: 'docker', rootless: null, cdi_dirs: []};
const PODMAN = {name: 'podman', rootless: true, cdi_dirs: BOTH};
const PODMAN_ETC = {name: 'podman', rootless: true, cdi_dirs: ['/etc/cdi']};
const PODMAN_OLD = {name: 'podman', rootless: true, cdi_dirs: null};
const ETC = '/etc/cdi/nvidia.yaml';
const RUN = '/var/run/cdi/nvidia.yaml';
const NVIDIA = 'nvidia.com/gpu=all';
const INTEL = {renderD128: {driver: 'i915', mode: 0o660}};
const text_of = nvidia_make.cdi_text;

test('a machine with no NVIDIA card lacks nothing for one, whatever files are on it', function (t) {
    const dir = dir_make(t);
    for (const engine of [DOCKER, DOCKER_OFF, PODMAN, PODMAN_OLD, null, undefined]) {
        card_make(dir, INTEL);
        file_write(dir, RUN, text_of());
        assert.deepStrictEqual([nvidia_lacks(engine, dir), program_devices.gpu_nodes_read(engine, dir)], [null, {'/dev/dri/renderD128': 'open'}]);

        // The driver is loaded, and drives nothing
        fs.mkdirSync(path.join(dir, 'sys/bus/pci/drivers/nvidia'), {recursive: true});
        assert.strictEqual(nvidia_lacks(engine, dir), null);
    }
});

test('an NVIDIA card is one more to an app beside Intel\'s and AMD\'s, and ROCm\'s node comes with those alone', function (t) {
    const dir = dir_make(t);
    nvidia_make(dir);
    assert.deepStrictEqual(program_devices.gpu_nodes_read(PODMAN, dir), {[NVIDIA]: 'open'});

    // The node NVIDIA's driver has there itself is not given by it
    nvidia_make(dir, {...INTEL, renderD129: {driver: 'nvidia', mode: 0o666}});
    assert.deepStrictEqual(program_devices.gpu_nodes_read(PODMAN, dir), {'/dev/dri/renderD128': 'open', [NVIDIA]: 'open'});
    nvidia_make(dir, INTEL, {files: {}});
    assert.deepStrictEqual(program_devices.gpu_nodes_read(PODMAN, dir), {'/dev/dri/renderD128': 'open', [NVIDIA]: 'closed'});

    const open = {[NVIDIA]: 'open', '/dev/kfd': 'open'};
    assert.deepStrictEqual(program_devices.nodes_of(['gpu'], open), [NVIDIA]);
    assert.deepStrictEqual(program_devices.nodes_of(['gpu'], {'/dev/dri/renderD128': 'open', ...open}), ['/dev/dri/renderD128', NVIDIA, '/dev/kfd']);
    assert.deepStrictEqual(program_devices.nodes_of(['gpu'], {...open, [NVIDIA]: 'closed'}), []);
    assert.deepStrictEqual(program_devices.nodes_of(['/dev/kvm'], open), ['/dev/kvm']);
});

test('what the card lacks is said by the engine, the toolkit\'s file and the driver', function (t) {
    const dir = dir_make(t);
    const good = text_of();
    const cases = [
        // No toolkit
        [{}, 'toolkit', 'toolkit'],
        [{[RUN]: good}, '', 'toolkit'],
        [{[ETC]: good}, '', ''],
        // A card of this kind under another name is not all of them, nor is another maker's
        [{[RUN]: good.replace('name: all', 'name: "1"')}, 'toolkit', 'toolkit'],
        [{[RUN]: good.replace('nvidia.com/gpu', 'example.com/gpu')}, 'toolkit', 'toolkit'],
        // Written for another driver, and for this one with a library that is gone
        [{[RUN]: text_of('535.01.02')}, 'file', 'toolkit'],
        [{[RUN]: good.replace('libcuda.so.550.54.14\n', 'libcuda.so.550.54.14.gone\n')}, 'file', 'toolkit'],
        [{[RUN]: good.replace('- path: /dev/nvidiactl', '- path: /dev/nvidia7')}, 'file', 'toolkit'],
        // The last folder wins, whichever file is right
        [{[ETC]: text_of('535.01.02'), [RUN]: good}, '', 'file'],
        [{[ETC]: good, [RUN]: text_of('535.01.02')}, 'file', ''],
        // Two in one folder are none to an engine; beside one that does not read, the good one is taken
        [{[RUN]: good, '/var/run/cdi/mine.yaml': good}, 'toolkit', 'toolkit'],
        [{[RUN]: good, '/var/run/cdi/mine.yaml': 'kind: [nvidia'}, '', 'toolkit'],
        [{[RUN]: good, '/var/run/cdi/mine.yaml.bak': good}, '', 'toolkit'],
        // Empty, broken, and one no toolkit wrote: too big to be read with every beat
        [{[RUN]: ''}, 'toolkit', 'toolkit'],
        [{[RUN]: '\u0000\u0001 kind'}, 'toolkit', 'toolkit'],
        [{[RUN]: `${good}${'# '.repeat(600*1024)}\n`}, 'toolkit', 'toolkit'],
        // The same in JSON, on one line or on many
        [{'/etc/cdi/nvidia.json': json_of()}, '', ''],
        [{'/etc/cdi/nvidia.json': JSON.stringify(JSON.parse(json_of()), null, 4)}, '', ''],
        [{'/etc/cdi/nvidia.json': json_of('535.01.02')}, 'file', 'file'],
        [{'/etc/cdi/nvidia.json': '{"kind": "nvidia.com/gpu", "devices": [{"name": "all"'}, 'toolkit', 'toolkit'],
    ];
    for (const [files, both, etc] of cases) {
        nvidia_make(dir, {}, {files});
        const title = JSON.stringify(files).slice(0, 300);
        assert.deepStrictEqual([DOCKER, PODMAN, PODMAN_ETC].map(v => nvidia_lacks(v, dir)), [both, both, etc], title);

        // An engine that reads none is said first: no file helps it. One told to read none is said last
        assert.deepStrictEqual([PODMAN_OLD, {name: 'podman'}, null, undefined].map(v => nvidia_lacks(v, dir)), ['engine', 'engine', 'engine', 'engine'], title);
        assert.strictEqual(nvidia_lacks(DOCKER_OFF, dir), (both === '') ? 'cdi' : both, title);
        assert.deepStrictEqual(program_devices.gpu_nodes_read(PODMAN, dir), {[NVIDIA]: (both === '') ? 'open' : 'closed'}, title);
    }
});

// Which the toolkit's 1.20.2 wrote, and its makers took out again
test('a file that mounts /dev/null is no good to a rootless engine alone', function (t) {
    const dir = nvidia_make(dir_make(t), {}, {files: {[RUN]: text_of(undefined, nvidia_make.VOID)}});
    file_write(dir, '/dev/null', '');
    assert.deepStrictEqual([DOCKER, {...PODMAN, rootless: false}, PODMAN].map(v => nvidia_lacks(v, dir)), ['', '', 'file']);
});

test('a driver that does not say its version, and folders that cannot be read, leave the card closed', function (t) {
    const dir = nvidia_make(dir_make(t));
    fs.writeFileSync(path.join(dir, 'sys/module/nvidia/version'), '\n');
    assert.strictEqual(nvidia_lacks(PODMAN, dir), 'file');
    fs.rmSync(path.join(dir, 'sys/module/nvidia/version'));
    assert.strictEqual(nvidia_lacks(PODMAN, dir), 'file');

    // One that is a file, as one closed to this user, stops an engine at it
    nvidia_make(dir);
    file_write(dir, '/etc/cdi', '');
    assert.strictEqual(nvidia_lacks(PODMAN, dir), 'toolkit');
    nvidia_make(dir);
    fs.rmSync(path.join(dir, RUN));
    fs.mkdirSync(path.join(dir, RUN));
    assert.strictEqual(nvidia_lacks(PODMAN, dir), 'toolkit', 'a folder by the file\'s name');
});

// NVIDIA's name is no file, and has no group: what it gives opens to everybody
test('the line of a container names NVIDIA\'s card beside the others, and asks no group for it', function (t) {
    const file = path.join(dir_make(t), 'renderD128');
    fs.writeFileSync(file, '');
    const gid = String(fs.statSync(file).gid);
    assert.deepStrictEqual([DOCKER, PODMAN, null].map(v => program_devices([NVIDIA], v)), [['--device', NVIDIA], ['--device', NVIDIA], ['--device', NVIDIA]]);
    assert.deepStrictEqual(program_devices([file, NVIDIA], DOCKER), ['--device', file, '--device', NVIDIA, '--group-add', gid]);
    assert.deepStrictEqual(program_devices([file, NVIDIA], PODMAN), ['--device', file, '--device', NVIDIA, '--group-add', 'keep-groups']);
});

// podman does not say where it reads, docker does
test('the folders an engine reads are podman\'s by its version, and docker\'s as it says', async function (t) {
    const podman = {
        '3.4.4': null,
        '4.0.3': null,
        '4.1.0': BOTH,
        '4.9.3': BOTH,
        '5.0.3': BOTH,
        '5.1.0': ['/etc/cdi'],
        '5.5.2': ['/etc/cdi'],
        '5.6.0': BOTH,
        '5.10.1': BOTH,
        '6.0.0-dev': BOTH,
    };
    for (const version of Object.keys(podman)) {
        assert.deepStrictEqual(await agent_cdi_dirs({name: 'podman', command: '/nowhere/podman', version}, 1000), podman[version], version);
    }
    const docker = [
        ['echo \'["/etc/cdi","/var/run/cdi"]\'', BOTH],
        ['echo \'["/srv/cdi"]\'', ['/srv/cdi']],
        ['echo \'[]\'', []],
        ['echo null', []],
        ['echo "template: can\'t evaluate field CDISpecDirs" >&2; exit 1', null],
        ['echo "<no value>"', null],
    ];
    const command = path.join(dir_make(t), 'docker');
    for (const [line, dirs] of docker) {
        fs.writeFileSync(command, `#!/bin/sh\n${line}\n`, {mode: 0o755});
        assert.deepStrictEqual(await agent_cdi_dirs({name: 'docker', command, version: '29.1.3'}, 5000), dirs, line);
    }
});

// The file of text_of, as the toolkit writes it with --format=json
function json_of(version = '550.54.14')
{
    return JSON.stringify({
        cdiVersion: '0.5.0',
        kind: 'nvidia.com/gpu',
        devices: [{name: 'all', containerEdits: {deviceNodes: [{path: '/dev/nvidia0'}]}}],
        containerEdits: {mounts: [{hostPath: `/usr/lib/x86_64-linux-gnu/libcuda.so.${version}`, containerPath: `/usr/lib/x86_64-linux-gnu/libcuda.so.${version}`}]},
    });
}

function file_write(dir, file, text)
{
    fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true});
    fs.writeFileSync(path.join(dir, file), text);
}

function dir_make(t)
{
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-nvidia-'));
    t.after(() => fs.rmSync(out, {recursive: true, force: true}));
    return out;
}
