const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See vps_added_only_to_watch_shows_its_numbers.md.
describe('VPS added only to watch shows its numbers | stories', function () {

    it('is online with its hostname, CPUs, memory and disk, and nothing runs on it', async function (t) {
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

        // The two lines, run on the VPS: the agent fetched from serviceman, then run with the token
        const fetched = await rig.call('GET', '/api/v1/agent.js');
        assert.strictEqual(fetched.status, 200);
        const file = path.join(rig.dir, 'serviceman-agent.js');
        fs.writeFileSync(file, fetched.body);
        rig.machine_start({file, token});

        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        const status = (await rig.call('GET', '/api/v1/status')).body;
        const machine = status.remotes[0].machine;
        assert.strictEqual(machine.hostname, os.hostname());
        assert.ok(machine.cpu.count > 0, 'its CPUs');
        assert.ok(machine.mem.total > 0, 'its memory');
        assert.ok(machine.disk.total > 0, 'its disk');
        assert.ok(rig.lines.some(v => /\[remote_online\] remote=vps1 /.test(v)), 'the log says it came');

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
