const agent_copy_grant = require('../src/agent/src/agent_copy_grant');
const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const crypto = require('crypto');
const door_token = require('../src/main/src/helpers/door_token');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const http = require('http');
const link_read = require('../src/helpers/link_read');
const link_send = require('../src/helpers/link_send');
const link_send_stream = require('../src/helpers/link_send_stream');
const net = require('net');
const os = require('os');
const path = require('path');
const remote_call = require('../src/main/src/helpers/remote_call');
const remote_disk = require('../src/main/src/helpers/remote_disk');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');
const timers = require('timers/promises');
const transfer_queue = require('../modules/file_manager/server/transfer_queue');
const tunnel_read = require('../src/main/src/helpers/tunnel_read');

const AGENT = path.join(__dirname, '..', 'src', 'agent', 'index.js');
const TOKENS = {server: 'cccccccccccccccccccccccccccccccc', laptop: 'dddddddddddddddddddddddddddddddd'};
const MB = 1024*1024;

// The person's case: 80 GB between two machines went through serviceman, each byte read and
// written once more by it. Straight, its links carry what is asked and how far it got, and the
// bytes go from one agent to the other.
test('a file and a folder go straight from one machine\'s agent to the other\'s, and next to nothing through serviceman', async function (t) {
    const rig = await rig_start(t);
    const film = crypto.randomBytes(100*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    const passed = links_bytes(rig);

    const file = await copied(rig, {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')}, {disk: 'laptop', dir: path.join(rig.dir, 'b')});
    assert.deepStrictEqual([file.phase, file.said, file.way, file.way_why, file.received], ['ok', '', 'straight', '', film.length]);
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0);
    assert.deepStrictEqual(fs.readdirSync(path.join(rig.dir, 'b')), ['film.bin'], 'no part left beside it');

    // Small files in tars, a big one in parts, links, empty folders, and names of any letters
    const from = path.join(rig.dir, 'a', '-my photos 2026');
    fs.mkdirSync(path.join(from, 'sub dir', '~'), {recursive: true});
    fs.mkdirSync(path.join(from, 'empty one', 'inner'), {recursive: true});
    fs.writeFileSync(path.join(from, 'big one.bin'), film.subarray(0, 40*MB));
    fs.writeFileSync(path.join(from, 'run.sh'), 'echo hi\n', {mode: 0o755});
    fs.writeFileSync(path.join(from, 'sub dir', '~', '-rf ünï'), 'a name like an option');
    fs.writeFileSync(path.join(from, 'empty.txt'), '');
    fs.symlinkSync('sub dir', path.join(from, 'a link'));
    fs.symlinkSync('/etc/hosts', path.join(from, 'hosts'));
    for (let i = 0; i < 1500; i++) {
        fs.writeFileSync(path.join(from, 'sub dir', `f ${i}.txt`), `file ${i}`);
    }
    const folder = await copied(rig, {disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b')});
    assert.deepStrictEqual([folder.phase, folder.said, folder.way, folder.files, folder.files_done, folder.left.unread], ['ok', '', 'straight', 1504, 1504, 0]);
    assert.strictEqual(child_process.spawnSync('diff', ['-r', '--no-dereference', from, path.join(rig.dir, 'b', '-my photos 2026')]).status, 0, 'the same, name by name and byte by byte');
    assert.notStrictEqual(fs.statSync(path.join(rig.dir, 'b', '-my photos 2026', 'run.sh')).mode & 0o100, 0);

    const through = links_bytes(rig) - passed;
    assert.ok(through < 2*MB, `140 MB copied, and ${through} bytes went through serviceman`);
    assert.strictEqual(rig.app.log_lines.filter(v => /\[transfer_way\] .*way=straight/.test(v)).length, 2, 'said once a copy');
    assert.strictEqual(rig.app.log_lines.some(v => v.includes('[peer_copy_refused]')), false);
});

// The page draws a copy that goes straight as it draws one through serviceman: the file on its
// way by name, how far it is, and the speed across the copy
test('a copy that goes straight says the file on its way and how far it is, and what the API answers of it', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'set');
    fs.mkdirSync(path.join(from, 'songs'), {recursive: true});
    for (let i = 0; i < 12; i++) {
        fs.writeFileSync(path.join(from, 'songs', `song ${i}.flac`), crypto.randomBytes(4*MB));
    }
    fs.writeFileSync(path.join(from, 'film.bin'), crypto.randomBytes(40*MB));
    const slow = await proxy_start(t, rig, 40*MB);
    const made = await control(rig, 'POST', '/api/v1/transfers', {from: {disk: 'server', path: from}, to: {disk: 'laptop', dir: path.join(rig.dir, 'b')}});
    const next = await control(rig, 'POST', '/api/v1/transfers', {from: {disk: 'server', path: path.join(from, 'film.bin')}, to: {disk: 'laptop', dir: path.join(rig.dir, 'c')}});
    assert.deepStrictEqual([made.body.way, made.body.way_why], [null, ''], 'no way yet');
    const seen = new Set();
    const halves = [];
    await wait_until(async function () {
        const item = (await control(rig, 'GET', '/api/v1/transfers')).body.items[0];
        if ((item.phase === 'copying') && (item.now !== null)) {
            seen.add(`${item.now.label} ${item.now.size}`);
            halves.push(item.now.done/item.now.size);
        }
        return item.phase === 'ok';
    });
    assert.ok(Array.from(seen).filter(v => v.startsWith('set/songs/song ')).length > 2, Array.from(seen).join(' | '));
    assert.ok(seen.has(`set/film.bin ${40*MB}`), Array.from(seen).join(' | '));
    assert.ok(halves.some(v => (v > 0) && (v < 1)), 'a file halfway is said halfway');
    assert.ok(slow.carried() > 88*MB, 'every byte went from one agent to the other');
    await wait_until(() => item_of(rig, next.body.id).phase === 'ok');
});

// A machine whose agent listens where nobody answers, its peer port off or the laptop off the
// tailnet; and an agent from before. The copy goes through serviceman at once, no try failed.
test('a copy whose machines do not reach each other goes through serviceman at once and says why; so does one of an older agent', async function (t) {
    const rig = await rig_start(t);
    const film = crypto.randomBytes(40*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    async function through(dir) {
        const phases = [];
        const item = await copied(rig, {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')}, {disk: 'laptop', dir: path.join(rig.dir, dir)}, v => phases.push(v.phase));
        assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, dir, 'film.bin')), film), 0);
        assert.strictEqual(phases.includes('retrying'), false, 'no try failed for it');
        return [item.phase, item.way, item.way_why];
    }
    const nobody = await free_port();
    rig.server.state.doors_peer = {addresses: ['127.0.0.1'], port: nobody};
    assert.deepStrictEqual(await through('b'), ['ok', 'serviceman', `laptop does not reach server at 127.0.0.1:${nobody}: connect ECONNREFUSED 127.0.0.1:${nobody}`]);
    assert.deepStrictEqual(await through('c'), ['ok', 'serviceman', `laptop does not reach server at 127.0.0.1:${nobody}: connect ECONNREFUSED 127.0.0.1:${nobody}`], 'the reason of an address not asked again yet is the one it gave');

    // An address that takes the connection and never answers is given up on after three seconds
    const deaf = net.createServer(function () {});
    await new Promise(v => deaf.listen(0, '127.0.0.1', v));
    t.after(() => deaf.close());
    rig.server.state.doors_peer = {addresses: ['127.0.0.1'], port: deaf.address().port};
    assert.deepStrictEqual(await through('d'), ['ok', 'serviceman', `laptop does not reach server at 127.0.0.1:${deaf.address().port}: no answer within 3 s`]);

    rig.server.state.doors_peer = null;
    rig.app.door_peers = {};
    assert.deepStrictEqual(await through('e'), ['ok', 'serviceman', 'server\'s agent listens for no other machine: its peer port is off, or it is not on the tailnet']);

    for (const name of ['laptop', 'server']) {
        const remote = rig.app.remote_by_name[name];
        const can = remote.state.resources.can;
        const can_old = can.filter(v => v !== 'copy_straight');

        // Each reading of the agent says anew what it can: an old one says the same every time
        Object.defineProperty(remote.state.resources, 'can', {
            configurable: true,
            get: function () {
                return can_old;
            },
            set: function () {},
        });
        assert.deepStrictEqual(await through(`old-${name}`), ['ok', 'serviceman', `${name}'s agent is older than straight copies: update it`]);
        Object.defineProperty(remote.state.resources, 'can', {configurable: true, enumerable: true, writable: true, value: can});
    }
});

// The way between the two breaks halfway: the copy goes on through serviceman from where the
// disk says it stands, never from the start, and straight again a few parts later
test('a copy that loses the other machine halfway goes on through serviceman from where it stood, and straight again once it answers', async function (t) {
    const rig = await rig_start(t);
    const film = crypto.randomBytes(200*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    const proxy = await proxy_start(t, rig, 80*MB);
    const passed = links_bytes(rig);
    const made = await control(rig, 'POST', '/api/v1/transfers', {from: {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')}, to: {disk: 'laptop', dir: path.join(rig.dir, 'b')}});
    const item = item_of(rig, made.body.id);
    const phases = new Set();
    const ways = [];
    await wait_until(() => item.received > 40*MB);
    const stood = item.received;
    proxy.cut();
    let least = Infinity;
    await wait_until(function () {
        phases.add(item.phase);
        least = Math.min(least, item.received);
        if (ways[ways.length - 1] !== `${item.way} ${item.way_why}`) {
            ways.push(`${item.way} ${item.way_why}`);
        }
        return item.phase === 'ok';
    });
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0);
    assert.strictEqual(phases.has('retrying'), false);
    assert.ok(least > stood - 32*MB, `carried on from ${stood}, never lower than ${least}`);
    assert.ok(ways.some(v => /^serviceman the way from server to laptop broke: /.test(v)), ways.join(' | '));
    assert.strictEqual(ways[ways.length - 1], 'straight ', 'the machine answers again');
    const through = links_bytes(rig) - passed;
    assert.ok((through > 20*MB) && (through < 2*70*MB), `one part of it went through serviceman: ${through}`);
});

// The same in the middle of a tar of small files: it goes again whole, and the file it was in
// leaves nothing beside itself
test('a folder that loses the other machine in the middle of a tar arrives whole, and no part of a file stays', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'songs');
    fs.mkdirSync(from, {recursive: true});
    for (let i = 0; i < 50; i++) {
        fs.writeFileSync(path.join(from, `song ${i}.flac`), crypto.randomBytes(MB));
    }
    const proxy = await proxy_start(t, rig, 40*MB);
    const made = await control(rig, 'POST', '/api/v1/transfers', {from: {disk: 'server', path: from}, to: {disk: 'laptop', dir: path.join(rig.dir, 'b')}});
    const item = item_of(rig, made.body.id);
    await wait_until(() => item.received > 10*MB);
    proxy.cut();
    await wait_until(() => item.phase !== 'copying');
    assert.deepStrictEqual([item.phase, item.said, item.files_done, item.way], ['ok', '', 50, 'serviceman']);
    assert.match(item.way_why, /^the way from server to laptop broke: /);
    assert.deepStrictEqual(fs.readdirSync(path.join(rig.dir, 'b', 'songs')).sort(), fs.readdirSync(from).sort());
    assert.strictEqual(child_process.spawnSync('diff', ['-r', from, path.join(rig.dir, 'b', 'songs')]).status, 0);
});

// The machine copied from dials serviceman anew: what it had opened ended with its link, and is
// opened again, with another secret, by the try that comes after
test('a copy whose machine loses its link to serviceman goes on straight once it is back, from where it stood', async function (t) {
    const rig = await rig_start(t);
    const film = crypto.randomBytes(120*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    const proxy = await proxy_start(t, rig, 60*MB);
    const {port} = rig.server.state.doors_peer;
    const made = await control(rig, 'POST', '/api/v1/transfers', {from: {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')}, to: {disk: 'laptop', dir: path.join(rig.dir, 'b')}});
    const item = item_of(rig, made.body.id);
    await wait_until(() => item.received > 40*MB);
    rig.server.state.socket.destroy();
    await wait_until(() => item.phase === 'retrying');
    assert.match(item.said, /^(remote server is offline|server cannot be reached)/);
    await wait_until(() => rig.server.state.phase === 'online');

    // Its hello said where it listens itself: the way the test slows is put back
    rig.server.state.doors_peer = {addresses: ['127.0.0.1'], port};
    await wait_until(() => item.phase === 'ok');
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0);
    assert.deepStrictEqual([item.way, item.way_why], ['straight', '']);
    assert.ok(proxy.carried() < 150*MB, `carried on from where it stood: ${proxy.carried()}`);
});

// Pause and Cancel end the bytes between the two machines at once, and what the one copied from
// was told to open is shut with them
test('a copy that goes straight is paused, carried on and cancelled: its part goes, and nothing stays open for it', async function (t) {
    const rig = await rig_start(t);
    const film = crypto.randomBytes(120*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    const proxy = await proxy_start(t, rig, 60*MB);
    const from = {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')};
    const made = await control(rig, 'POST', '/api/v1/transfers', {from, to: {disk: 'laptop', dir: path.join(rig.dir, 'b')}});
    const item = item_of(rig, made.body.id);
    await wait_until(() => item.received > 10*MB);
    await control(rig, 'POST', '/api/v1/transfers/pause', {});
    await wait_until(() => (item.phase === 'paused') && (proxy.open() === 0));
    const carried = proxy.carried();
    await timers.setTimeout(500);
    assert.strictEqual(proxy.carried(), carried, 'nothing goes while it is paused');
    assert.strictEqual((await stream_ask(rig.peer, `/copy/${item.id}`, 'a'.repeat(64))).status, 403);
    await wait_until(() => rig.app.log_lines.filter(v => /method=copy_grant_end/.test(v)).length === 1);
    await control(rig, 'POST', '/api/v1/transfers/resume', {});
    await wait_until(() => item.phase === 'ok');
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0);
    assert.ok(proxy.carried() < 160*MB, 'carried on from where it stood');
    assert.strictEqual(item.way, 'straight');

    const given_up = item_of(rig, (await control(rig, 'POST', '/api/v1/transfers', {from, to: {disk: 'laptop', dir: path.join(rig.dir, 'c')}})).body.id);
    await wait_until(() => given_up.received > 10*MB);
    await control(rig, 'POST', `/api/v1/transfers/${given_up.id}/cancel`, {});
    await wait_until(() => (given_up.phase === 'cancelled') && (proxy.open() === 0));
    await wait_until(() => fs.readdirSync(path.join(rig.dir, 'c')).length === 0);
    assert.deepStrictEqual(Object.keys(rig.laptop.state.streams), []);
});

// The machine copied to has every byte of a part, and its answer does not come: nothing is left
// to stop on the way in, and the copy still stands or goes at a word of the person
test('a straight copy whose machine took every byte and does not say so is paused and cancelled at once, and the part it has is carried on from', async function (t) {
    let link = null;
    const rig = await rig_start(t, async function (port) {
        link = await link_start(t, port);
        return link.port;
    });
    const film = crypto.randomBytes(20*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    const proxy = await proxy_start(t, rig, 40*MB);
    const from = {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')};
    async function stood_without_answer(dir) {
        const item = item_of(rig, (await control(rig, 'POST', '/api/v1/transfers', {from, to: {disk: 'laptop', dir}})).body.id);
        await wait_until(() => item.received > MB);
        link.hold();
        await wait_until(() => fs.readdirSync(dir).some(v => fs.statSync(path.join(dir, v)).size === film.length));
        await wait_until(() => proxy.open() === 0);
        assert.deepStrictEqual([item.phase, item.received < film.length], ['copying', true], 'serviceman does not know it is in');
        return item;
    }

    const item = await stood_without_answer(path.join(rig.dir, 'b'));
    await control(rig, 'POST', '/api/v1/transfers/pause', {});
    await wait_until(() => item.phase === 'paused', 1000);
    link.release();
    const carried = proxy.carried();
    await control(rig, 'POST', '/api/v1/transfers/resume', {});
    await wait_until(() => item.phase === 'ok');
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0);
    assert.strictEqual(proxy.carried(), carried, 'what it had is not sent again');

    const given_up = await stood_without_answer(path.join(rig.dir, 'c'));
    await control(rig, 'POST', `/api/v1/transfers/${given_up.id}/cancel`, {});
    await wait_until(() => given_up.phase === 'cancelled', 1000);
    await wait_until(() => fs.readdirSync(path.join(rig.dir, 'c')).length === 0);
    assert.deepStrictEqual(Object.keys(rig.laptop.state.streams), []);
    link.release();
});

// The same with nobody there to press anything: the stall cuts it, the machine lets go of the
// part, and the next try goes on from what is in
test('a straight copy whose machine took every byte and does not say so is cut once it stood long enough, and goes on through serviceman', async function (t) {
    let link = null;
    const rig = await rig_start(t, async function (port) {
        link = await link_start(t, port);
        return link.port;
    });
    const film = crypto.randomBytes(40*MB);
    fs.writeFileSync(path.join(rig.dir, 'film.bin'), film);
    const proxy = await proxy_start(t, rig, 80*MB);
    const log = [];
    const queue = transfer_queue({
        disk_of: v => remote_disk(rig.app, rig.app.remote_by_name[v]),
        straight_of: () => ({peer: rig.server.state.doors_peer, why: ''}),
        log: (event, fields) => log.push({event, fields}),
        stall_ms: 1500,
    });
    const item = queue.add({disk: 'server', path: path.join(rig.dir, 'film.bin')}, {disk: 'laptop', dir: path.join(rig.dir, 'b')});
    await wait_until(() => item.received > MB);
    link.hold();
    await wait_until(() => item.phase === 'retrying');
    assert.match(item.said, /^nothing moved for /);
    assert.deepStrictEqual(log.filter(v => v.event === 'transfer_stalled').map(v => v.fields.way), ['straight']);
    assert.strictEqual(fs.statSync(path.join(rig.dir, 'b', fs.readdirSync(path.join(rig.dir, 'b'))[0])).size, 32*MB, 'the whole part is there');
    const carried = proxy.carried();
    link.release();
    await wait_until(() => item.phase === 'ok');
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0);
    assert.deepStrictEqual([item.way, proxy.carried()], ['serviceman', carried]);
});

// Whatever the far end did last, the cut of a step (a stall, Pause, Cancel) ends it here at once
// and says so there; one the far end let go of without a word is over too, and never waited on
test('a straight step is over at once when it is cut, and when its machine ends it without an answer', async function (t) {
    const cut = new Error('nothing moved for 30s');
    const moved = JSON.stringify({read: 100, taken: 100, now: null});
    const cases = [
        {name: 'nothing came', far: [], cut, said: /^nothing moved for 30s$/},
        {name: 'every byte is taken and the answer does not come', far: [['d', `${moved}\n`]], cut, said: /^nothing moved for 30s$/},
        {name: 'the answer stops in the middle of its line', far: [['d', `${moved}\n{"said":{"rec`]], cut, said: /^nothing moved for 30s$/},
        {name: 'the far end is done and never answered', far: [['d', `${moved}\n`], ['e', '']], said: /^the machine said nothing about the copy$/},
        {name: 'the far end is gone without a word', far: [['x', '{}']], said: /^the machine said nothing about the copy$/},
        {name: 'the far end is gone with one', far: [['x', '{"code":"ENOSPC","message":"no space left"}']], said: /^no space left$/},
        {name: 'the stream is let go of here without a word', far: [], drop: true, said: /^the copy's stream was closed before the machine answered$/},
    ];
    for (const fetch of ['part_fetch', 'tar_fetch']) {
        for (const item of cases) {
            const far = await far_start(t);
            const disk = remote_disk({}, far.remote, {root: '/b'});
            const heard = [];
            const step = (fetch === 'part_fetch') ? disk.part_fetch({}, '.', 'film.bin', 'ab', 0, v => heard.push(v)) : disk.tar_fetch({}, '.', v => heard.push(v));
            const over = step.answer.then(() => 'answered', e => e.message);
            await wait_until(() => far.frames.length === 1);
            for (const [kind, text] of item.far) {
                far.send(kind, text);
            }
            await wait_until(() => (heard.length > 0) || (item.far.some(v => v[0] === 'd') === false));
            if (item.cut !== undefined) {
                step.destroy(item.cut);
            }
            if (item.drop === true) {
                Object.values(far.remote.state.streams)[0].destroy();
            }
            assert.match(await Promise.race([over, timers.setTimeout(1000, 'still waited on', {ref: false})]), item.said, `${fetch}: ${item.name}`);
            await wait_until(() => Object.keys(far.remote.state.streams).length === 0);
            if (item.cut !== undefined) {
                await wait_until(() => far.frames.length === 2);
                assert.deepStrictEqual([far.frames[1].kind, JSON.parse(far.frames[1].text).message], ['x', item.cut.message], 'the far end hears it is over');
            }
        }
    }
});

// What a machine is told a copy may read is that folder or that file, for as long as the copy
// goes, and for its own secret: a peer's port is reached by every device of the tailnet
test('a copy\'s grant opens the folder or the file copied and nothing else, to its own secret alone, and ends with the copy and with the link', async function (t) {
    const rig = await rig_start(t);
    const photos = path.join(rig.dir, 'a', 'photos');
    fs.mkdirSync(photos, {recursive: true});
    fs.writeFileSync(path.join(photos, 'a b.txt'), 'inside');
    fs.writeFileSync(path.join(rig.dir, 'a', 'key'), 'a key');
    fs.writeFileSync(path.join(rig.dir, 'a', 'photos-old.txt'), 'beside');
    fs.symlinkSync('../key', path.join(photos, 'out.txt'));
    fs.symlinkSync('..', path.join(photos, 'up'));
    const [one, other] = ['1'.repeat(16), '2'.repeat(16)];
    const [secret, secret2] = ['a'.repeat(64), 'b'.repeat(64)];
    function grant(id, given, asked) {
        return remote_call(rig.app, rig.server, 'copy_grant', {id, secret: given, path: asked});
    }
    await grant(one, secret, photos);
    await grant(other, secret2, path.join(rig.dir, 'a', 'key'));

    // Nobody without the copy's own secret: none, a wrong one, another copy's, the machine's own
    for (const given of ['', 'a'.repeat(63), 'c'.repeat(64), secret2, 'undefined', 'null', door_token(rig.app, 'server')]) {
        assert.strictEqual((await stream_ask(rig.peer, `/copy/${one}`, given)).status, 403, given);
    }
    assert.strictEqual((await stream_ask(rig.peer, '/copy/constructor', secret)).status, 403);
    assert.strictEqual((await stream_ask(rig.peer, `/copy/${one}/..`, secret)).status, 403);

    // Each refusal is a line in the log, which comes over the machine's link, behind the answer
    await wait_until(() => rig.app.log_lines.filter(v => v.includes('[peer_copy_refused]')).length === 9);

    // Its folder, and nothing outside it, whatever the name says
    async function read(asked) {
        const said = await copy_ask(rig.peer, one, secret, {read: {path: asked}});
        return (said.error === null) ? said.bytes.toString('utf8') : said.error.code;
    }
    assert.strictEqual(await read('./a b.txt'), 'inside');
    assert.strictEqual(await read(path.join(photos, 'a b.txt')), 'inside');
    for (const asked of ['../key', './../key', '../photos-old.txt', path.join(rig.dir, 'a', 'key'), '/etc/hosts', './out.txt', './up/key', '~/.ssh/id_ed25519', './nope/../../key']) {
        assert.strictEqual(await read(asked), 'EPEERREFUSED', asked);
    }
    for (const ask of [{tar: {dir: '..', names: ['key']}}, {tar: {dir: '.', names: ['../key']}}, {tar: {dir: '.', names: ['up/key']}}, {tar: {dir: './up', names: ['key']}}, {tar: {dir: '.', names: []}}, {list: {path: '.'}}, null]) {
        assert.strictEqual((await copy_ask(rig.peer, one, secret, ask)).error.code, 'EPEERREFUSED', JSON.stringify(ask));
    }
    const missing = await copy_ask(rig.peer, one, secret, {read: {path: './none.txt'}});
    assert.match(missing.error.message, /^ENOENT: /, 'what the disk says is passed on as it is');
    assert.strictEqual((await copy_ask(rig.peer, other, secret2, {read: {path: '.'}})).bytes.toString('utf8'), 'a key', 'the one file of a file\'s copy');
    assert.strictEqual((await copy_ask(rig.peer, other, secret2, {read: {path: '../photos/a b.txt'}})).error.code, 'EPEERREFUSED');

    // The folder granted is the one that was there: another put under its name since is not it
    fs.renameSync(photos, `${photos}-moved`);
    fs.symlinkSync(rig.dir, photos);
    assert.strictEqual(await read(path.join(photos, 'a', 'key')), 'EPEERREFUSED');

    // The copy is over: its secret opens nothing. And so it is once the link it was given over ends.
    await remote_call(rig.app, rig.server, 'copy_grant_end', {id: one});
    assert.strictEqual((await stream_ask(rig.peer, `/copy/${one}`, secret)).status, 403);
    assert.strictEqual((await stream_ask(rig.peer, `/copy/${other}`, secret2)).status, 101);
    rig.server.state.socket.destroy();
    await wait_until(async () => (await stream_ask(rig.peer, `/copy/${other}`, secret2)).status === 403);

    // No secret is ever in a log, of serviceman's or of a machine's
    const said = rig.app.log_lines.concat(rig.said.server, rig.said.laptop).join('\n');
    assert.match(said, /method=copy_grant id=1111111111111111 path=/);
    assert.strictEqual(said.includes(secret) || said.includes(secret2), false);
});

// A stream open under a grant ends with it, whichever way the grant ends
test('a grant that ends shuts the stream open under it, and one that is not a copy\'s is refused', async function (t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-grant-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    fs.writeFileSync(path.join(dir, 'a.txt'), 'a');
    const id = '3'.repeat(16);
    const [link, link2] = [{}, {}];
    assert.throws(() => agent_copy_grant(link, {id, secret: 'short', path: dir}), /a secret/);
    assert.throws(() => agent_copy_grant(link, {id: 'x', secret: 'a'.repeat(64), path: dir}), /an id/);
    assert.throws(() => agent_copy_grant(link, {id, secret: 'a'.repeat(64), path: ''}), /a file or a folder/);
    assert.throws(() => agent_copy_grant(link, {id, secret: 'a'.repeat(64), path: path.join(dir, 'none')}), /ENOENT/);
    assert.strictEqual(agent_copy_grant.of(id), null);

    agent_copy_grant(link, {id, secret: 'a'.repeat(64), path: dir});
    const held = {destroyed: false, destroy: function () {
        this.destroyed = true;
    }};
    agent_copy_grant.of(id).stream = held;

    // Asked again by the next try, with a new secret: the one before it is over
    agent_copy_grant(link, {id, secret: 'b'.repeat(64), path: dir});
    assert.deepStrictEqual([held.destroyed, agent_copy_grant.of(id).secret, agent_copy_grant.of(id).stream], [true, 'b'.repeat(64), null]);
    agent_copy_grant.link_end(link2);
    assert.notStrictEqual(agent_copy_grant.of(id), null, 'another link\'s end is nothing to it');
    agent_copy_grant.link_end(link);
    assert.strictEqual(agent_copy_grant.of(id), null);
});

// The machine copied to keeps a straight copy within the folder it makes, as one through
// serviceman; and what a disk itself refuses ends or skips as it did
test('a straight copy is kept within the folder it makes, and a file that cannot be read is left out as before', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'proj');
    const outside = path.join(rig.dir, 'outside');
    fs.mkdirSync(path.join(from, 'lib'), {recursive: true});
    fs.mkdirSync(outside);
    fs.mkdirSync(path.join(rig.dir, 'b', 'proj'), {recursive: true});
    fs.writeFileSync(path.join(from, 'lib', 'evil.txt'), 'evil');
    fs.symlinkSync(outside, path.join(rig.dir, 'b', 'proj', 'lib'));
    const evil = await copied(rig, {disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b')});
    assert.deepStrictEqual([evil.phase, fs.readdirSync(outside)], ['error', []]);
    assert.match(evil.said, /^a link on laptop leads out of proj, the folder being copied: /);

    fs.writeFileSync(path.join(from, 'closed.txt'), 'closed', {mode: 0o000});
    fs.writeFileSync(path.join(from, 'open.txt'), 'open');
    const some = await copied(rig, {disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'c')});
    assert.deepStrictEqual([some.phase, some.said, some.way, some.left.names.map(v => v.path)], ['ok', '1 name could not be copied', 'straight', ['closed.txt']]);
    assert.strictEqual(fs.readFileSync(path.join(rig.dir, 'c', 'proj', 'open.txt'), 'utf8'), 'open');
    const none = await copied(rig, {disk: 'server', path: path.join(from, 'none.txt')}, {disk: 'laptop', dir: path.join(rig.dir, 'c')});
    assert.deepStrictEqual([none.phase, /ENOENT/.test(none.said)], ['error', true]);
});

// A machine copied from that says more than it was asked for fills no disk: the other takes the
// part it asked and no more
test('a machine that sends more than the part asked of it is not listened to further, and the copy goes on through serviceman', async function (t) {
    const rig = await rig_start(t);
    const film = crypto.randomBytes(2*MB);
    fs.mkdirSync(path.join(rig.dir, 'a'));
    fs.writeFileSync(path.join(rig.dir, 'a', 'film.bin'), film);
    const flood = http.createServer();
    flood.on('upgrade', function (req, socket) {
        const block = Buffer.alloc(MB);
        function pour() {
            while ((socket.destroyed === false) && link_send(socket, 'd', block)) {
                flood.sent++;
            }
        }
        flood.sent = 0;
        socket.on('error', function () {
            socket.destroy();
        });
        socket.on('drain', pour);
        socket.write('HTTP/1.1 101 Switching Protocols\r\nconnection: Upgrade\r\nupgrade: serviceman-stream\r\n\r\n');
        pour();
    });
    await new Promise(v => flood.listen(0, '127.0.0.1', v));
    t.after(function () {
        flood.close();
        flood.closeAllConnections();
    });
    rig.server.state.doors_peer = {addresses: ['127.0.0.1'], port: flood.address().port};
    const item = await copied(rig, {disk: 'server', path: path.join(rig.dir, 'a', 'film.bin')}, {disk: 'laptop', dir: path.join(rig.dir, 'b')});
    assert.deepStrictEqual([item.phase, item.way, item.way_why], ['ok', 'serviceman', `the way from server to laptop broke: it sent more than the ${film.length} bytes asked for`]);
    assert.strictEqual(Buffer.compare(fs.readFileSync(path.join(rig.dir, 'b', 'film.bin')), film), 0, 'what it said is not in the file');
});

// Both ends on one machine, a folder copied beside itself: its agent reads its own disk, and
// the bytes go over no link and no network
test('a copy within one machine is read and written by its agent alone, its peer port off or not', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'proj');
    fs.mkdirSync(path.join(from, 'empty'), {recursive: true});
    fs.writeFileSync(path.join(from, 'film.bin'), crypto.randomBytes(40*MB));
    fs.writeFileSync(path.join(from, 'a b.txt'), 'small');
    rig.laptop.state.doors_peer = null;
    rig.app.door_peers = {};
    const passed = links_bytes(rig);
    const item = await copied(rig, {disk: 'laptop', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b')});
    assert.deepStrictEqual([item.phase, item.said, item.way, item.way_why, item.files_done], ['ok', '', 'straight', '', 2]);
    assert.strictEqual(child_process.spawnSync('diff', ['-r', from, path.join(rig.dir, 'b', 'proj')]).status, 0);
    const through = links_bytes(rig) - passed;
    assert.ok(through < MB, `${through} bytes went through serviceman`);
});

// serviceman in this process with two machines, each an agent of this repository that listens
// for its peers on 127.0.0.1 at a port of its own, as on the tailnet each listens at its own
// address. All of it goes when the test ends.
// `port_of`, for a test that stands between laptop's agent and serviceman: the port the agent
// dials in place of serviceman's
async function rig_start(t, port_of)
{
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-straight-')));
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    }, __dirname));
    app.state_dir = path.join(dir, 'state');
    const servers = await server_start(app);
    const control_port = servers.control.address().port;
    const agents = [];
    const said = {server: [], laptop: []};
    t.after(function () {
        for (const agent of agents) {
            agent.kill('SIGKILL');
        }
        for (const remote of app.remotes) {
            if (remote.state.socket !== null) {
                remote.state.socket.destroy();
            }
        }
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    for (const name of Object.keys(TOKENS)) {
        const env = {SERVICEMAN_AGENT_DIR: path.join(dir, `agent-${name}`), SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port())};
        fs.mkdirSync(env.SERVICEMAN_AGENT_DIR);
        const port = ((name === 'laptop') && (port_of !== undefined)) ? await port_of(control_port) : control_port;
        const agent = child_process.spawn(process.execPath, [AGENT, '--url', `http://127.0.0.1:${port}`, '--token', TOKENS[name]], {stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, env)});
        agent.stdout.on('data', v => said[name].push(v.toString('utf8')));
        agent.stderr.on('data', v => said[name].push(v.toString('utf8')));
        agents.push(agent);
    }
    const [server, laptop] = [app.remote_by_name.server, app.remote_by_name.laptop];

    // Both here, and the link of each measured: the blast that measures it goes over it too
    await wait_until(() => app.remotes.every(v => (v.state.phase === 'online') && (v.state.throughput_bps !== null) && (v.state.doors_peer !== null)));
    return {dir, app, control_port, server, laptop, peer: server.state.doors_peer, said};
}

// A way between the two machines that a test slows and cuts: what listens where server's agent
// said it does, and passes the bytes on at `bytes_per_s`
async function proxy_start(t, rig, bytes_per_s)
{
    const far = rig.server.state.doors_peer;
    const sockets = new Set();
    let carried = 0;
    const server = net.createServer({allowHalfOpen: true}, function (near) {
        const on = net.connect({host: far.addresses[0], port: far.port, allowHalfOpen: true});
        for (const [socket, other] of [[near, on], [on, near]]) {
            sockets.add(socket);
            socket.on('error', function () {
                socket.destroy();
            });
            socket.on('close', function () {
                sockets.delete(socket);
                other.destroy();
            });
        }
        near.pipe(on);
        on.on('end', () => near.end());
        on.on('data', function (chunk) {
            carried += chunk.length;
            near.write(chunk);
            on.pause();
            setTimeout(() => on.resume(), chunk.length*1000/bytes_per_s);
        });
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    function cut() {
        for (const socket of sockets) {
            socket.destroy();
        }
    }
    t.after(function () {
        cut();
        server.close();
    });
    rig.server.state.doors_peer = {addresses: ['127.0.0.1'], port: server.address().port};
    return {cut, carried: () => carried, open: () => sockets.size};
}

// The link of a machine that a test holds one way: what the agent says waits here from hold() to
// release(), and what serviceman says goes on to it
async function link_start(t, port)
{
    const sockets = new Set();
    const kept = [];
    let held = false;
    const server = net.createServer(function (near) {
        const on = net.connect({host: '127.0.0.1', port});
        for (const [socket, other] of [[near, on], [on, near]]) {
            sockets.add(socket);
            socket.on('error', function () {
                socket.destroy();
            });
            socket.on('close', () => other.destroy());
        }
        on.pipe(near);
        near.on('data', function (chunk) {
            if (held) {
                kept.push([on, chunk]);
                return;
            }
            on.write(chunk);
        });
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    t.after(function () {
        for (const socket of sockets) {
            socket.destroy();
        }
        server.close();
    });
    return {
        port: server.address().port,
        hold: function () {
            held = true;
        },
        release: function () {
            held = false;
            for (const [on, chunk] of kept.splice(0)) {
                on.write(chunk);
            }
        },
    };
}

// A machine that is a test's own hand: a link whose far end writes down the frames that come,
// {kind, text}, and sends what it is told on the stream they came of
async function far_start(t)
{
    const server = net.createServer();
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    const near = net.connect({host: '127.0.0.1', port: server.address().port});
    const far = await new Promise(v => server.once('connection', v));
    t.after(function () {
        near.destroy();
        far.destroy();
        server.close();
    });
    const remote = {name: 'laptop', state: {phase: 'online', socket: near, streams: {}, next_stream_id: 0, throughput_bps: null}};
    const frames = [];
    let id = null;
    link_read(near, function (kind, body) {
        tunnel_read(remote, kind, body);
    });
    link_read(far, function (kind, body) {
        id = body.readUInt32BE(0);

        // Room for more is no word on the step
        if (kind !== 'r') {
            frames.push({kind, text: body.subarray(4).toString('utf8')});
        }
    });
    return {remote, frames, send: (kind, text) => link_send_stream(far, kind, id, Buffer.from(text))};
}

// Every byte that came to serviceman over the two links and went from it over them
function links_bytes(rig)
{
    return rig.app.remotes.reduce((sum, v) => sum + v.state.socket.bytesRead + v.state.socket.bytesWritten, 0);
}

// One copy, asked as the page asks it, until it is over; seen(item) looks at it meanwhile
async function copied(rig, from, to, seen)
{
    const made = await control(rig, 'POST', '/api/v1/transfers', {from, to});
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    await wait_until(function () {
        const item = item_of(rig, made.body.id);
        if (seen !== undefined) {
            seen(item);
        }
        return ['ok', 'error'].includes(item.phase);
    });
    return (await control(rig, 'GET', '/api/v1/transfers')).body.items.find(v => v.id === made.body.id);
}

function item_of(rig, id)
{
    return rig.app.transfers.items.find(v => v.id === id);
}

async function control(rig, method, url_path, value)
{
    const answer = await fetch_host({port: rig.control_port, host: '127.0.0.1', path: url_path, method, body: (value === undefined) ? undefined : JSON.stringify(value)});
    return {status: answer.status, body: JSON.parse(answer.body)};
}

// A stream asked of a peer's agent by hand: the status it answered, and the socket of a 101
function stream_open(peer, url_path, secret)
{
    return new Promise(function (resolve, reject) {
        const req = http.request({host: peer.addresses[0], port: peer.port, path: url_path, headers: {'connection': 'Upgrade', 'upgrade': 'serviceman-stream', 'x-serviceman-peer': secret}});
        req.on('upgrade', (res, socket) => resolve({status: 101, socket}));
        req.on('response', function (res) {
            res.resume();
            resolve({status: res.statusCode, socket: null});
        });
        req.on('error', reject);
        req.end();
    });
}

async function stream_ask(peer, url_path, secret)
{
    const opened = await stream_open(peer, url_path, secret);
    if (opened.socket !== null) {
        const closed = new Promise(v => opened.socket.once('close', v));
        opened.socket.destroy();
        await closed;
    }
    return {status: opened.status};
}

// One thing of a granted copy asked by hand, as another machine's agent asks it: its bytes, or
// the error it was answered with
async function copy_ask(peer, id, secret, ask)
{
    const opened = await stream_open(peer, `/copy/${id}`, secret);
    assert.strictEqual(opened.status, 101);
    return await new Promise(function (resolve, reject) {
        const chunks = [];
        opened.socket.on('error', reject);
        opened.socket.on('close', () => reject(new Error('closed with no answer')));
        link_read(opened.socket, function (kind, body) {
            if (kind === 'd') {
                chunks.push(body);
                return;
            }
            resolve({bytes: Buffer.concat(chunks), error: (kind === 'x') ? JSON.parse(body.toString('utf8')) : null});
            opened.socket.destroy();
        });
        link_send(opened.socket, 'o', Buffer.from(JSON.stringify(ask)));
    });
}

async function wait_until(ready, timeout_ms)
{
    const deadline = Date.now() + ((timeout_ms === undefined) ? 40000 : timeout_ms);
    for (;;) {
        if (await ready()) {
            return;
        }
        if (Date.now() >= deadline) {
            throw new Error('the condition never came true');
        }
        await timers.setTimeout(20);
    }
}
