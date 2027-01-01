const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See vps_added_only_to_watch_shows_its_numbers.md.
describe('VPS added only to watch shows its numbers | stories', function () {

    it('is online with its hostname, CPUs, memory and disk, and their numbers, and nothing runs on it', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            services: [],
        });
        // New remote: the page makes the token and keeps the remote with it
        const token = crypto.randomBytes(16).toString('hex');
        const added = await rig.call('POST', '/api/v1/remotes', {remote: {name: 'vps1', token}});
        assert.strictEqual(added.status, 200);
        assert.deepStrictEqual(added.body.notes, ['remote vps1: new remote, waiting for its agent to dial in']);
        assert.deepStrictEqual((await rig.call('GET', '/api/v1/status')).body.remotes.map(v => [v.name, v.phase]), [['vps1', 'offline']]);

        // The command Connect gives, run on the VPS in the home folder: systemd is told to keep
        // the agent up, and starts it as its unit says
        const home = home_make(rig.dir);
        const said = command_run(await rig.page_command(token), home);
        assert.match(said, /the agent is up — systemctl --user status serviceman-agent/);
        const dir = path.join(home, 'serviceman-agent');
        const unit = fs.readFileSync(path.join(home, '.config', 'systemd', 'user', 'serviceman-agent.service'), 'utf8');
        assert.ok(unit.includes(`EnvironmentFile=${dir}/env\nExecStart=${process.execPath} ${dir}/agent.js\n`), unit);
        const env = env_read(path.join(dir, 'env'));
        assert.strictEqual(env.SERVICEMAN_TOKEN, token);
        const vps = rig.machine_start({file: path.join(dir, 'agent.js'), dir, token, env});

        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].machine.mem.free !== null, 'vps1 sends its numbers');
        const status = (await rig.call('GET', '/api/v1/status')).body;
        const machine = status.remotes[0].machine;
        assert.strictEqual(machine.hostname, os.hostname());
        assert.ok(machine.cpu.count > 0, 'its CPUs');
        assert.ok(machine.mem.total > 0, 'its memory');
        assert.ok(machine.disk.total > 0, 'its disk');
        assert.ok(rig.lines.some(v => /\[remote_online\] remote=vps1 /.test(v)), 'the log says it came');

        // Its numbers, servermon's, which runs as the agent keeps a log folder, and writes there
        assert.strictEqual(machine.servermon.state, 'running');
        assert.ok((machine.cpu_busy >= 0) && (machine.cpu_busy <= 1), `how busy its CPUs are: ${machine.cpu_busy}`);
        assert.ok(machine.load >= 0, `its load: ${machine.load}`);
        assert.ok((machine.mem.free > 0) && (machine.mem.free <= machine.mem.total), 'its free memory');
        assert.ok((machine.disk.free > 0) && (machine.disk.free <= machine.disk.total), 'its free disk');
        assert.ok(fs.readdirSync(path.join(dir, 'logs', 'servermon')).some(v => /^\d{8}\.jsonl$/.test(v)), 'servermon writes beside the agent');

        // All of it is in the one folder: the home folder has nothing else new in sight
        assert.ok(['agent.js', 'env', 'logs', 'servermon.js', 'status.sock'].every(v => fs.existsSync(path.join(dir, v))), `the agent's folder: ${fs.readdirSync(dir)}`);
        assert.deepStrictEqual(fs.readdirSync(home).filter(v => !v.startsWith('.')).sort(), ['notes.txt', 'serviceman-agent']);

        // Nothing more than the machine: no service, no container on it
        assert.deepStrictEqual(status.services, []);
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).remotes, [{name: 'vps1', token}]);
        const docker = JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8'));
        assert.deepStrictEqual(docker.containers, {});
        assert.deepStrictEqual(docker.commands.filter(v => /^(create|pull|run|start)\b/.test(v)), [], 'docker was asked to run nothing');
    });

    it('refuses an agent with a token no machine holds, and the agent says why', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: crypto.randomBytes(16).toString('hex')}],
            services: [],
        });
        const stranger = rig.machine_start({token: crypto.randomBytes(16).toString('hex'), argv: ['--once']});
        await stranger.ended;
        assert.ok(stranger.lines.some(v => /refused the link: 403 no remote in the config holds that token/.test(v)), stranger.lines.join('\n'));
        assert.deepStrictEqual((await rig.call('GET', '/api/v1/status')).body.remotes.map(v => [v.name, v.phase]), [['vps1', 'offline']]);
        assert.ok(rig.lines.some(v => /\[remote_refused\] from=127\.0\.0\.1 reason=unknown_token/.test(v)), 'the log says who was refused');
    });

});

// Ann's home folder on the VPS, a file of hers in it
function home_make(dir)
{
    const out = path.join(dir, 'home');
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'notes.txt'), 'hers');
    return out;
}

// What `command` says, run in `home` as a person runs it, not as root. The VPS's systemd is a
// stand-in that says yes, so nothing is set up on the computer the tests run on
function command_run(command, home)
{
    const bin = fs.mkdtempSync(path.join(path.dirname(home), 'bin-'));
    const stand_ins = {id: 'if [ "$1" = -u ]; then echo 1000; else echo ann; fi', loginctl: 'echo Linger=yes', sudo: 'exit 1', systemctl: 'exit 0'};
    for (const [name, body] of Object.entries(stand_ins)) {
        fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, {mode: 0o755});
    }
    const env = {HOME: home, PATH: [bin, path.dirname(process.execPath), '/usr/bin', '/bin'].join(':')};
    return child_process.execFileSync('sh', ['-c', command], {cwd: home, env, encoding: 'utf8'});
}

// An env file as systemd reads it, a name and a value a line
function env_read(file)
{
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    return Object.fromEntries(lines.map(v => [v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)]));
}
