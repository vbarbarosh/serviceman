const agent_engine_read = require('../src/agent/src/agent_engine_read');
const agent_podman_helpers_write = require('../src/agent/src/agent_podman_helpers_write');
const agent_program_docker_start = require('../src/agent/src/agent_program_docker_start');
const agent_program_install = require('../src/agent/src/agent_program_install');
const agent_program_step = require('../src/agent/src/agent_program_step');
const agent_say = require('../src/agent/src/agent_say');
const agent_service_target = require('../src/agent/src/agent_service_target');
const assert = require('assert');
const child_process = require('child_process');
const env_from_engine = require('../src/helpers/env_from_engine');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const test = require('node:test');

// The machine's own helper, in these tests: what it was started with, and as which process
const HELPER = '#!/bin/sh\necho "pid=$$ soft=$(ulimit -Sn) hard=$(ulimit -Hn) path=$PATH" "$@"\nexit 7\n';
// A podman that notes, for each container it starts, the helpers it finds. Its site and its shop, a
// compose folder, are asleep: neither says a port before it is started
const PODMAN = `#!/bin/sh
note() { echo "$1 $(command -v slirp4netns) $(command -v pasta)" >> "$MACHINE_DIR/started"; : > "$MACHINE_DIR/$1.done"; }
case "$1 $4" in
'--version ') echo 'podman version 4.9.3' ;;
info*) echo "true $MACHINE_DIR/podman.sock" ;;
inspect*) echo 'false|demo/site|site|abc|sha256:1||' ;;
port*) [ -e "$MACHINE_DIR/start.done" ] && echo "127.0.0.1:$SITE_PORT" ;;
'compose ps') [ -e "$MACHINE_DIR/up.done" ] && echo '{"Name":"shop-web-1","Service":"web","Publishers":[{"URL":"127.0.0.1","TargetPort":80,"PublishedPort":'$SITE_PORT'}]}' ;;
run*) note run ;;
start*) note start ;;
'compose up') note up ;;
esac
`;

test('the machine\'s own helper runs in place of the script, as podman asked for it, with a limit of open files', function (t) {
    const machine = machine_make(t);
    const env = env_from_engine({helpers: agent_podman_helpers_write()}, process.env);
    const own = Number(child_process.execFileSync('/bin/sh', ['-c', 'ulimit -Hn'], {encoding: 'utf8'}));
    for (const [name, limit] of [['slirp4netns', 4096], ['pasta', 16384]]) {
        const ran = child_process.spawnSync(name, ['--netns', '/run/user/1000/netns/a b', '-t', '127.0.0.1/8080'], {env, encoding: 'utf8'});
        const most = Math.min(limit, own);
        assert.deepStrictEqual([ran.status, ran.stdout], [7, `pid=${ran.pid} soft=${most} hard=${most} path=${machine.bin} --netns /run/user/1000/netns/a b -t 127.0.0.1/8080\n`]);
    }
    const lower = child_process.spawnSync('/bin/sh', ['-c', 'ulimit -n 100; slirp4netns'], {env, encoding: 'utf8'});
    assert.match(lower.stdout, / soft=100 hard=100 /, 'a machine whose own limit is lower keeps it');
    assert.strictEqual(lower.stderr, '');
});

test('every container the agent starts has a network with a limit: a program\'s, one for a line of its life, one a door wakes', async function (t) {
    const machine = machine_make(t);
    fs.writeFileSync(path.join(machine.bin, 'podman'), PODMAN, {mode: 0o755});
    const site = http.createServer((req, res) => res.end('ok'));
    await new Promise(v => site.listen(0, '127.0.0.1', v));
    t.after(() => site.close());
    Object.assign(process.env, {MACHINE_DIR: machine.dir, SITE_PORT: String(site.address().port)});
    const options = {docker: 'docker', docker_default: true};
    const params = {container: 'serviceman-notes', service: 'notes', spec: 'abc', cwd: path.join(machine.dir, 'notes'), image: 'node:26-alpine', user: null, command: 'bin/run', env: {PATH: `${machine.bin}:/usr/bin:/bin`}, port: 8080, volumes: []};

    await agent_program_docker_start(options, params, null);
    await agent_program_install(options, Object.assign({install: 'bin/configure', update: null, mark: 'one', look: false, made: false, force: false}, params), null);
    await agent_program_step(options, Object.assign({line: 'bin/build'}, params), null);
    const table = {self: 'vps1', services: {
        site: {machine: 'vps1', kind: 'docker', service: 'site', container: 'serviceman-site', port: 80},
        shop: {machine: 'vps1', kind: 'compose', service: 'shop', cwd: '/home/user/shop', port: 80},
    }};
    assert.strictEqual((await agent_service_target(table, 'site', options)).port, site.address().port);
    assert.strictEqual((await agent_service_target(table, 'shop', options)).port, site.address().port);

    const helpers = ['slirp4netns', 'pasta'].map(v => path.join(machine.dir, 'agent', 'bin.podman', v)).join(' ');
    assert.deepStrictEqual(fs.readFileSync(path.join(machine.dir, 'started'), 'utf8').trim().split('\n'), [`run ${helpers}`, `run ${helpers}`, `run ${helpers}`, `start ${helpers}`, `up ${helpers}`]);
});

test('where the folder cannot be written podman runs as it did, and the agent says a container has no limit', async function (t) {
    const machine = machine_make(t);
    fs.writeFileSync(path.join(machine.bin, 'podman'), PODMAN, {mode: 0o755});
    fs.mkdirSync(path.join(machine.dir, 'agent'));
    fs.writeFileSync(path.join(machine.dir, 'agent', 'bin.podman'), 'a file, where the folder goes');
    const said = [];
    agent_say.sink_set((time, tail) => said.push(tail));
    t.after(() => agent_say.sink_set(null));
    const engine = await agent_engine_read({docker: 'docker', docker_default: true});
    assert.strictEqual(engine.name, 'podman');
    assert.match(child_process.spawnSync('slirp4netns', [], {env: env_from_engine(engine, process.env), encoding: 'utf8'}).stdout, /^pid=/);
    assert.strictEqual(said.filter(v => v.includes('[agent_podman_helpers_error] ')).length, 1);
    assert.match(said[0], / then="a container may take every UDP port of this machine"$/);
});

// A machine with nothing on its PATH but the helpers podman has there, and an agent of its own:
// {dir, bin}; the test's end puts the env back
function machine_make(t)
{
    const before = Object.assign({}, process.env);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-helpers-'));
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    for (const name of ['slirp4netns', 'pasta']) {
        fs.writeFileSync(path.join(bin, name), HELPER, {mode: 0o755});
    }
    Object.assign(process.env, {PATH: bin, SERVICEMAN_AGENT_DIR: path.join(dir, 'agent'), SERVICEMAN_LOG_DIR: 'none'});
    t.after(function () {
        for (const name of ['PATH', 'SERVICEMAN_AGENT_DIR', 'SERVICEMAN_LOG_DIR', 'MACHINE_DIR', 'SITE_PORT']) {
            if (before[name] === undefined) {
                delete process.env[name];
                continue;
            }
            process.env[name] = before[name];
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return {dir, bin};
}
