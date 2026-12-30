const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const timers = require('timers/promises');
const {describe, it} = require('node:test');

const MB = 1024*1024;
const PART_BYTES = 32*MB;
const FILM_BYTES = 500*MB;

// See copies_between_two_servers_go_on_after_serviceman_is_restarted.md.
describe('Copies between two servers go on after serviceman is restarted | stories', function () {

    it('carries on two folders where a restart cut them, and both arrive whole', async function (t) {
        const remotes = ['server1', 'server2'].map(v => ({name: v, token: crypto.randomBytes(16).toString('hex')}));

        // Nobody visits a service here, so nothing holds that door's port while serviceman is
        // stopped: one the system picked could be another program's before it starts again
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: await free_port()},
            control: {host: 'serviceman.localhost', port: 0},
            remotes,
            services: [],
        });
        for (const remote of remotes) {
            rig.machine_start({token: remote.token, env: {SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port())}});
        }
        async function servers_online() {
            return (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online');
        }
        await rig.until(servers_online, 'both servers dial in');

        // Small here, where his are 80 GB
        const old = path.join(rig.dir, 'old');
        const film = path.join(old, 'films', 'a film.mkv');
        fs.mkdirSync(path.join(old, 'films', 'to watch'), {recursive: true});
        file_fill(film, FILM_BYTES);
        fs.mkdirSync(path.join(old, 'photos', '2026'), {recursive: true});
        for (let i = 0; i < 300; i++) {
            fs.writeFileSync(path.join(old, 'photos', '2026', `photo ${i}.jpg`), crypto.randomBytes(50*1024));
        }
        fs.symlinkSync('2026/photo 7.jpg', path.join(old, 'photos', 'best.jpg'));
        for (const name of ['films', 'photos']) {
            const made = await rig.call('POST', '/api/v1/transfers', {from: {disk: 'server1', path: path.join(old, name)}, to: {disk: 'server2', dir: path.join(rig.dir, 'new')}});
            assert.strictEqual(made.status, 200, JSON.stringify(made.body));
        }

        // serviceman goes in the middle of the film
        const asked = await copies_until(rig, v => v[0].received > 2*PART_BYTES);
        await rig.serviceman_stop();
        const stood = part_bytes(path.join(rig.dir, 'new', 'films'));
        assert.ok((stood > PART_BYTES) && (stood < FILM_BYTES), `the film was cut at ${stood} bytes`);

        await rig.serviceman_start();
        const kept = (await rig.call('GET', '/api/v1/transfers')).body.items;
        assert.deepStrictEqual(kept.map(v => [v.id, v.name, v.size, v.files]), asked.map(v => [v.id, v.name, v.size, v.files]), 'both are on the list at once');
        assert.ok(kept[0].received >= PART_BYTES, `the film is as far as it was: ${kept[0].received}`);

        const over = await copies_until(rig, v => v.every(vv => ['ok', 'error'].includes(vv.phase)));
        assert.deepStrictEqual(over.map(v => [v.name, v.phase, v.said, v.files_done]), [['films', 'ok', '', 1], ['photos', 'ok', '', 300]]);
        assert.strictEqual(child_process.spawnSync('diff', ['-r', '--no-dereference', old, path.join(rig.dir, 'new')]).status, 0, 'both are there as they were, and no part of a file beside them');
        const line = rig.lines.find(v => v.includes('[transfer_continued]'));
        assert.ok(Number(/ bytes=(\d+)/.exec(line)[1]) >= PART_BYTES, line);

        // Once more, and what is over is still there, until it is cleared
        await rig.serviceman_stop();
        await rig.serviceman_start();
        assert.deepStrictEqual((await rig.call('GET', '/api/v1/transfers')).body.items.map(v => v.phase), ['ok', 'ok']);
        await rig.call('POST', '/api/v1/transfers/clear', {});
        assert.deepStrictEqual((await rig.call('GET', '/api/v1/transfers')).body.items, []);
    });

});

// The copies as the page reads them, once `ready(items)` is true of them; asked often, since the
// film is over in a second here
async function copies_until(rig, ready)
{
    const end = Date.now() + 60000;
    for (;;) {
        const {items} = (await rig.call('GET', '/api/v1/transfers')).body;
        if (ready(items)) {
            return items;
        }
        assert.ok(Date.now() < end, `the copies never came so far: ${JSON.stringify(items.map(v => [v.name, v.phase, v.said]))}`);
        await timers.setTimeout(20);
    }
}

// How much of a file on its way into a folder is there: the size of its part
function part_bytes(dir)
{
    const name = fs.readdirSync(dir).find(v => v.endsWith('.part'));
    return fs.statSync(path.join(dir, name)).size;
}

function file_fill(file, size)
{
    const block = crypto.randomBytes(MB);
    const fd = fs.openSync(file, 'w');
    for (let i = 0; i < size/MB; i++) {
        block.writeUInt32BE(i, 0);
        fs.writeSync(fd, block);
    }
    fs.closeSync(fd);
}
