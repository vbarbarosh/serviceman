const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const MB = 1024*1024;

// See folders_copied_between_two_servers_go_straight_from_one_to_the_other.md.
describe('Folders copied between two servers go straight from one to the other | stories', function () {

    it('copies two folders whole, and serviceman carries none of their bytes', async function (t) {
        const remotes = ['server1', 'server2'].map(v => ({name: v, token: crypto.randomBytes(16).toString('hex')}));
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes,
            services: [],
        });

        // Both on this computer, where a tailnet would give each an address of its own
        for (const remote of remotes) {
            rig.machine_start({token: remote.token, env: {SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port())}});
        }
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both servers dial in');
        await rig.until(() => rig.lines.filter(v => /\[remote_measure_ok\]/.test(v)).length === 2, 'the link of each is measured');

        // Small here, where hers are 80 GB
        const old = path.join(rig.dir, 'old');
        fs.mkdirSync(path.join(old, 'films', 'to watch'), {recursive: true});
        fs.writeFileSync(path.join(old, 'films', 'a film.mkv'), crypto.randomBytes(70*MB));
        fs.mkdirSync(path.join(old, 'photos', '2026'), {recursive: true});
        for (let i = 0; i < 300; i++) {
            fs.writeFileSync(path.join(old, 'photos', '2026', `photo ${i}.jpg`), crypto.randomBytes(100*1024));
        }
        fs.symlinkSync('2026/photo 7.jpg', path.join(old, 'photos', 'best.jpg'));

        // One photo under two names, a hard link, as programs keep what they have twice
        fs.linkSync(path.join(old, 'photos', '2026', 'photo 8.jpg'), path.join(old, 'photos', 'cover.jpg'));

        const before = serviceman_read(rig);
        const asked = [];
        for (const name of ['films', 'photos']) {
            const made = await rig.call('POST', '/api/v1/transfers', {from: {disk: 'server1', path: path.join(old, name)}, to: {disk: 'server2', dir: path.join(rig.dir, 'new')}});
            assert.strictEqual(made.status, 200, JSON.stringify(made.body));
            asked.push(made.body.id);
        }
        let items = [];
        await rig.until(async function () {
            items = (await rig.call('GET', '/api/v1/transfers')).body.items;
            return items.every(v => ['ok', 'error'].includes(v.phase));
        }, 'both folders are copied', 60000);
        assert.deepStrictEqual(items.map(v => v.id), asked);
        assert.deepStrictEqual(items.map(v => [v.name, v.phase, v.said, v.way, v.way_why, v.files_done]), [
            ['films', 'ok', '', 'straight', '', 1],
            ['photos', 'ok', '', 'straight', '', 301],
        ]);
        assert.strictEqual(child_process.spawnSync('diff', ['-r', '--no-dereference', old, path.join(rig.dir, 'new')]).status, 0, 'both are there as they were');
        const read = serviceman_read(rig) - before;
        assert.ok(read < 5*MB, `100 MB were copied, and serviceman read ${read} bytes meanwhile`);
    });

});

// How many bytes the serviceman of the story has read so far, from its links and all else, as the
// system counts them for its process
function serviceman_read(rig)
{
    for (const pid of fs.readdirSync('/proc').filter(v => /^\d+$/.test(v))) {
        let argv;
        try {
            argv = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
        }
        catch {
            continue;
        }
        if (argv[2] === rig.config_path) {
            return Number(/^rchar: (\d+)$/m.exec(fs.readFileSync(`/proc/${pid}/io`, 'utf8'))[1]);
        }
    }
    throw new Error('serviceman does not run');
}
