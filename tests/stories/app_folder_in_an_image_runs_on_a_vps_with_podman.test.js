const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const PODMAN_BIN = path.join(__dirname, '..', 'bin', 'podman');
// The install line the page's form gives an app folder
const INSTALL = 'if [ -e bin/configure ]; then bin/configure; fi && if [ -e bin/build ]; then bin/build; fi';

// See app_folder_in_an_image_runs_on_a_vps_with_podman.md.
describe('App folder in an image runs on a VPS with podman | stories', function () {

    it('is set up and answers there, sleeps and wakes, and outlives a restart of the agent', async function (t) {
        const {rig, token, env, folder} = await vps_make(t);

        const agent = rig.machine_start({token, docker: null, env});
        await rig.until(async () => (await vps_status_read(rig)).phase === 'online', 'vps1 dials in');
        assert.strictEqual((await vps_status_read(rig)).machine.docker, 'podman 4.9.3');

        const first = await rig.visit('notes.localhost', '/hello');
        assert.strictEqual(first.status, 200, first.body);
        assert.match(first.body, /^hello from serviceman-notes at notes\.localhost\/hello/);
        assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'configured'), 'utf8'), 'yes\n');
        assert.strictEqual(fs.statSync(path.join(folder, 'data')).uid, process.getuid());
        assert.strictEqual(fs.readFileSync(path.join(folder, 'build', 'made'), 'utf8'), 'yes\n');

        const pid = container_notes_read().pid;
        assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/stop')).status, 202);
        await rig.until(async () => (await service_notes_read(rig)).phase === 'stopped', 'notes stops');
        assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'}, 'its container is stopped');

        const again = await rig.visit('notes.localhost', '/again');
        assert.strictEqual(again.status, 200, again.body);
        assert.strictEqual(podman_lines_read(v => (v[0] === 'run') && v.includes('-d')).length, 1, 'the container made at first is the one started');
        assert.deepStrictEqual(podman_lines_read(v => v.includes('node:26-alpine')), [], 'podman is given the whole name');
        const helpers = fs.readFileSync(`${process.env.SERVICEMAN_TEST_STATE}.helpers`, 'utf8').trim().split('\n');
        assert.deepStrictEqual(helpers, Array(3).fill(path.join(agent.dir, 'bin.podman', 'slirp4netns')), 'its set-up, its first start and the next one each have a network with a limit');

        const running = container_notes_read().pid;
        agent.process.kill('SIGTERM');
        await agent.ended;
        rig.machine_start({token, docker: null, env});
        await rig.until(() => rig.lines.some(v => /\[service_adopt_ok\] service=notes /.test(v)), 'the agent that starts finds it');
        assert.strictEqual(container_notes_read().pid, running, 'and it is the one that ran');
        assert.strictEqual((await rig.visit('notes.localhost', '/still')).status, 200);
    });

    it('says at once that catatonit is missing, and starts once it is installed', async function (t) {
        const {rig, token, env, folder} = await vps_make(t);
        const no_catatonit = `${process.env.SERVICEMAN_TEST_STATE}.no-init`;
        fs.writeFileSync(no_catatonit, '');
        rig.machine_start({token, docker: null, env});
        await rig.until(async () => (await vps_status_read(rig)).phase === 'online', 'vps1 dials in');

        const refused = await rig.visit('notes.localhost', '/hello');
        assert.strictEqual(refused.status, 502);
        assert.match(refused.body, /podman on vps1 has no catatonit, .*sudo apt install catatonit/);
        assert.deepStrictEqual(podman_lines_read(v => (v[0] === 'pull') || (v[0] === 'run')), []);
        assert.deepStrictEqual(fs.readdirSync(folder), ['bin']);

        fs.rmSync(no_catatonit);
        assert.strictEqual((await rig.visit('notes.localhost', '/hello')).status, 200);
    });

});

// serviceman with notes on vps1, whose agent finds podman and no docker: {rig, token, env, folder},
// `env` what its line sets, `folder` the app's
async function vps_make(t)
{
    const token = crypto.randomBytes(16).toString('hex');
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token}],
        services: [],
    });
    const folder = path.join(rig.dir, 'notes');
    file_write(path.join(folder, 'bin', 'configure'), '#!/bin/sh\nmkdir -p data && echo yes > data/configured\n');
    file_write(path.join(folder, 'bin', 'build'), '#!/bin/sh\nmkdir -p build && echo yes > build/made\n');
    file_write(path.join(folder, 'bin', 'run'), '#!/bin/sh\nexec node server.js\n');

    // All there is to run on the VPS: podman, and the node its agent runs on
    const bin = path.join(rig.dir, 'bin');
    fs.mkdirSync(bin);
    fs.symlinkSync(PODMAN_BIN, path.join(bin, 'podman'));
    fs.symlinkSync(process.execPath, path.join(bin, 'node'));
    const added = await rig.call('POST', '/api/v1/services', {service: {
        name: 'notes',
        type: 'shell',
        remote: 'vps1',
        cwd: folder,
        image: 'node:26-alpine',
        command: 'bin/run',
        publish: {host: 'notes.localhost', port: 8080},
        lifecycle: {install: INSTALL},
    }});
    assert.strictEqual(added.status, 200, JSON.stringify(added.body));
    return {rig, token, env: {PATH: bin}, folder};
}

function file_write(file, text)
{
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, text, {mode: 0o755});
}

async function vps_status_read(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => v.name === 'vps1');
}

async function service_notes_read(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'notes');
}

// The container of notes as the stand-in keeps it: {pid, …}, pid null once stopped
function container_notes_read()
{
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8')).containers['serviceman-notes'];
}

// The command lines podman was given that `picked` takes, a list of words each
function podman_lines_read(picked)
{
    return fs.readFileSync(`${process.env.SERVICEMAN_TEST_STATE}.podman`, 'utf8').trim().split('\n').map(v => JSON.parse(v)).filter(v => picked(v));
}
