const agent_engine_read = require('../src/agent/src/agent_engine_read');
const agent_resources = require('../src/agent/src/agent_resources');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

const DOCKER = path.join(__dirname, 'bin', 'docker');
const PODMAN = path.join(__dirname, 'bin', 'podman');

test('docker is taken where it is, podman where there is no docker, and the docker of podman-docker is podman', async function (t) {
    const both = machine_make(t, {docker: DOCKER, podman: PODMAN});
    assert.deepStrictEqual([(await agent_engine_read(both)).name, both.docker], ['docker', 'docker']);
    assert.deepStrictEqual([(await agent_engine_read(both)).helpers, fs.existsSync(path.join(both.dir, 'agent'))], [null, false], 'docker has a network of its own');

    const alone = machine_make(t, {podman: PODMAN});
    assert.deepStrictEqual(await agent_engine_read(alone), {
        command: 'podman',
        name: 'podman',
        version: '4.9.3',
        rootless: true,
        socket: path.join(alone.dir, 'podman.sock'),
        init: true,
        helpers: path.join(alone.dir, 'agent', 'bin.podman'),
    });
    assert.strictEqual(alone.docker, 'podman', 'every other line of the agent runs it from then on');

    const under_its_name = machine_make(t, {docker: PODMAN, podman: PODMAN});
    assert.deepStrictEqual([(await agent_engine_read(under_its_name)).name, under_its_name.docker], ['podman', 'podman']);
});

test('a command that was given is the one that runs, whatever else is there', async function (t) {
    const given = Object.assign(machine_make(t, {docker: DOCKER}), {docker: PODMAN, docker_default: false});
    const engine = await agent_engine_read(given);
    assert.deepStrictEqual([engine.name, engine.command, given.docker], ['podman', PODMAN, PODMAN]);

    const absent = Object.assign(machine_make(t, {docker: DOCKER, podman: PODMAN}), {docker: '/nowhere/docker', docker_default: false});
    assert.deepStrictEqual([(await agent_engine_read(absent)).name, absent.docker], ['docker', '/nowhere/docker']);
});

test('an engine is asked for until there is one, and is kept once there is', async function (t) {
    const options = machine_make(t, {});
    assert.strictEqual((await agent_resources(options)).docker, null);
    assert.strictEqual((await agent_resources(options)).engine, null);

    fs.symlinkSync(PODMAN, path.join(options.dir, 'podman'));
    assert.strictEqual((await agent_resources(options)).docker, 'podman 4.9.3');

    // Its containers run in podman: a docker put there since takes nothing over
    fs.symlinkSync(DOCKER, path.join(options.dir, 'docker'));
    assert.strictEqual((await agent_resources(options)).docker, 'podman 4.9.3');
});

test('the hello says podman, that it is rootless, and its socket once somebody turned it on', async function (t) {
    const options = machine_make(t, {podman: PODMAN});
    const off = await agent_resources(options);
    assert.deepStrictEqual([off.docker, off.docker_socket, off.engine], ['podman 4.9.3', null, {name: 'podman', rootless: true, init: true}]);

    fs.writeFileSync(path.join(options.dir, 'podman.sock'), '');
    assert.strictEqual((await agent_resources(options)).docker_socket, path.join(options.dir, 'podman.sock'));

    const docker = await agent_resources(machine_make(t, {docker: DOCKER}));
    assert.deepStrictEqual([docker.docker, docker.engine], ['docker 28.0.0-fake', {name: 'docker', rootless: null, init: null}]);
});

test('a podman without catatonit says so, until it is installed, and leaves no container of the asking', async function (t) {
    const options = machine_make(t, {podman: PODMAN});
    const no_init = `${process.env.SERVICEMAN_TEST_STATE}.no-init`;
    fs.writeFileSync(no_init, '');
    assert.strictEqual((await agent_resources(options)).engine.init, false);
    assert.strictEqual((await agent_engine_read(options)).init, false);

    fs.rmSync(no_init);
    assert.strictEqual((await agent_engine_read(options)).init, true);
    const asked = fs.readFileSync(`${process.env.SERVICEMAN_TEST_STATE}.podman`, 'utf8').trim().split('\n').map(v => JSON.parse(v));
    const made = asked.findLastIndex(v => v[0] === 'create');
    assert.deepStrictEqual(asked[made + 1], ['rm', '--force', asked[made][asked[made].indexOf('--name') + 1]]);

    const count = asked.length;
    await agent_engine_read(options);
    assert.strictEqual(fs.readFileSync(`${process.env.SERVICEMAN_TEST_STATE}.podman`, 'utf8').trim().split('\n').length, count, 'and asks no more');
});

// The options of an agent nobody gave a docker command, on a machine whose PATH holds what
// `commands` names and node, nothing else; the test's end puts the PATH back
function machine_make(t, commands)
{
    const before = Object.assign({}, process.env);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-engine-'));
    for (const name of Object.keys(commands)) {
        fs.symlinkSync(commands[name], path.join(dir, name));
    }
    fs.symlinkSync(process.execPath, path.join(dir, 'node'));
    Object.assign(process.env, {PATH: dir, SERVICEMAN_AGENT_DIR: path.join(dir, 'agent'), SERVICEMAN_TEST_STATE: path.join(dir, 'docker.json')});
    delete process.env.DOCKER_HOST;
    t.after(function () {
        for (const name of ['PATH', 'SERVICEMAN_AGENT_DIR', 'SERVICEMAN_TEST_STATE', 'DOCKER_HOST']) {
            if (before[name] === undefined) {
                delete process.env[name];
                continue;
            }
            process.env[name] = before[name];
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return {dir, docker: 'docker', docker_default: true, tailscale: path.join(dir, 'no-tailscale')};
}
