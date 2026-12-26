const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const stream = require('stream');
const test = require('node:test');
const timers = require('timers/promises');
const transfer_queue = require('../server/transfer_queue');
const transfer_store = require('../server/transfer_store');

const PART_BYTES = 10;

// The person's case: a server restarted in the middle of a copy forgot it and what was in line,
// without a word. Now the one after it goes on by itself, from the part the copy had reached.
test('a file\'s copy cut by a restart goes on from the part it reached, and the one in line after it', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghijklmnopqrstuvwxyz0123456789', '/a/next.txt': 'the next one'});
    rig.stand_at('/a/film.bin', 20);
    const first = queue_make(rig);
    const film = first.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    const next = first.add({disk: 'nas', path: '/a/next.txt'}, {disk: 'laptop', dir: '/b'});
    await until(() => (rig.standing === 1) && (next.size !== null));
    assert.deepStrictEqual(rig.reads, ['/a/film.bin 0', '/a/film.bin 10', '/a/film.bin 20']);

    const second = rig.restarted();
    assert.deepStrictEqual(second.items.map(v => [v.id, v.name, v.size, v.received]), [[film.id, 'film.bin', 36, 20], [next.id, 'next.txt', 12, 0]], 'here at once, before any disk is');
    await until(() => second.items.every(v => v.phase === 'ok'));
    assert.deepStrictEqual(rig.reads.slice(3), ['/a/film.bin 20', '/a/film.bin 30', '/a/next.txt 0', '/a/next.txt 10'], 'not one byte that was in is read again');
    assert.deepStrictEqual(rig.laptop, {'/b/film.bin': 'abcdefghijklmnopqrstuvwxyz0123456789', '/b/next.txt': 'the next one'});
    assert.deepStrictEqual(rig.said(['transfers_restored', 'transfer_continued', 'transfer_begin']), [
        ['transfer_begin', '/a/film.bin'],
        ['transfers_restored', {going: 2, over: 0, paused: false}],
        ['transfer_continued', '/a/film.bin'],
        ['transfer_begin', '/a/next.txt'],
    ]);
});

test('a folder\'s copy cut by a restart goes on from the step it reached, its walk not asked again', async function (t) {
    const rig = rig_make(t, {'/a/set/big.bin': 'a file bigger than a tar takes', '/a/set/one.txt': 'one', '/a/set/sub dir/two.txt': 'two'}, [{path: 'link', target: '/etc/hosts'}]);
    rig.stand_at('tar', 1);
    const first = queue_make(rig, {small_bytes: 5});
    first.add({disk: 'nas', path: '/a/set'}, {disk: 'laptop', dir: '/b'});
    await until(() => rig.standing === 1);
    const walk_file = path.join(rig.dir, `${first.items[0].id}.walk`);
    const written = fs.statSync(walk_file).ino;
    assert.strictEqual(rig.walks, 1);

    const second = rig.restarted({small_bytes: 5});
    const [item] = second.items;
    assert.deepStrictEqual([item.kind, item.files, item.files_done, item.received], ['dir', 3, 1, 30], 'the big file is in');
    await until(() => item.phase === 'ok');
    assert.strictEqual(rig.walks, 1);
    assert.deepStrictEqual(rig.made, ['mkdir set', 'part big.bin', 'tar one.txt sub dir/two.txt', 'tar one.txt sub dir/two.txt', 'link link'], 'the tar goes again whole, and nothing before it');
    assert.deepStrictEqual([item.files_done, item.received, item.path, item.left.unread], [3, 36, '/b/set', 0]);
    assert.strictEqual(fs.existsSync(walk_file), false, 'nobody asks for the walk once the copy is over');
    assert.notStrictEqual(written, undefined);
});

// Every step writes what the copy is at, and not its walk again: a folder has as many names as
// it likes
test('a folder\'s walk is written once, and each step writes a small file', async function (t) {
    const files = {};
    for (let i = 0; i < 40; i++) {
        files[`/a/set/a rather long name of a file ${i}.bin`] = `bigger than the tar takes ${i}`;
    }
    const rig = rig_make(t, files);
    const walks = new Set();
    let longest = 0;
    const queue = queue_make(rig, {small_bytes: 5, seen: function () {
        for (const name of fs.readdirSync(rig.dir)) {
            const stat = fs.statSync(path.join(rig.dir, name));
            if (name.endsWith('.walk')) {
                walks.add(`${stat.ino} ${stat.mtimeMs}`);
            }
            else {
                longest = Math.max(longest, stat.size);
            }
        }
    }});
    const item = queue.add({disk: 'nas', path: '/a/set'}, {disk: 'laptop', dir: '/b'});
    await until(() => item.phase === 'ok');
    assert.strictEqual(walks.size, 1);
    assert.ok(longest < 2000, `the longest was ${longest} bytes`);
});

test('a paused queue is paused after a restart, the copy under way where it stood: Resume goes on, Cancel takes its part away', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghijklmnopqrstuvwxyz0123456789', '/a/next.txt': 'the next one'});
    rig.stand_at('/a/film.bin', 20);
    const first = queue_make(rig);
    first.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    first.add({disk: 'nas', path: '/a/next.txt'}, {disk: 'laptop', dir: '/b'});
    await until(() => (rig.standing === 1) && (first.items[1].size !== null));
    first.pause();
    await until(() => first.items[0].phase === 'paused');
    const reads = rig.reads.length;

    const second = rig.restarted();
    assert.deepStrictEqual([second.paused, second.items.map(v => v.phase)], [true, ['paused', 'waiting']]);
    assert.strictEqual(second.items[0].paused_at, first.items[0].paused_at, 'paused since then, the time away with it');
    await timers.setTimeout(50);
    assert.strictEqual(rig.reads.length, reads, 'nothing is read');
    assert.deepStrictEqual(rig.said(['transfer_continued']), [], 'and nothing is said to go on');

    // Started once more and carried on by hand
    const third = rig.restarted();
    third.resume();
    await until(() => third.items.every(v => v.phase === 'ok'));
    assert.strictEqual(rig.laptop['/b/film.bin'], 'abcdefghijklmnopqrstuvwxyz0123456789');
    assert.ok(third.items[0].paused_ms >= 50);
    assert.strictEqual(rig.restarted().paused, false);

    rig.stand_at('/a/film.bin', 10);
    third.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/c'});
    await until(() => rig.standing === 2);
    third.pause();
    await until(() => third.items[2].phase === 'paused');
    assert.strictEqual(Object.keys(rig.parts).length, 1);
    const fourth = rig.restarted();
    fourth.cancel(fourth.items[2].id);
    await until(() => fourth.items[2].phase === 'cancelled');
    await until(() => Object.keys(rig.parts).length === 0);
    assert.strictEqual(fourth.paused, false, 'nothing left to carry on');
});

test('a copy cancelled as the server stops is not carried on by the next one', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghijklmnopqrstuvwxyz0123456789'});
    rig.stand_at('/a/film.bin', 20);
    const first = queue_make(rig);
    const item = first.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => rig.standing === 1);
    const kept = fs.readFileSync(path.join(rig.dir, `${item.id}.json`), 'utf8');
    first.cancel(item.id);

    // The word is written, and the server is gone before the copy could end
    fs.writeFileSync(path.join(rig.dir, `${item.id}.json`), JSON.stringify(Object.assign(JSON.parse(kept), {cancelled: true})));
    const second = rig.restarted();
    await until(() => second.items[0].phase === 'cancelled');
    assert.deepStrictEqual(rig.laptop, {});
});

// A finish whose answer was lost with the server: the file is in place, and is not copied again
test('a copy whose server stopped as its last part was in is over after the restart, nothing read again', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghij'});
    rig.stand_at('finish', 1);
    const first = queue_make(rig);
    first.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => rig.standing === 1);
    const second = rig.restarted();
    await until(() => second.items[0].phase === 'ok');
    assert.deepStrictEqual(rig.reads, ['/a/film.bin 0']);
    assert.strictEqual(second.items[0].path, '/b/film.bin');
});

// The file has the date it had where it came from, years before the finish that was sent
test('it is over as well when the disk gives a file the date it came with', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghij'});
    rig.dates['/a/film.bin'] = Date.parse('2019-03-02T10:00:00Z');
    rig.stand_at('finish', 1);
    const first = queue_make(rig);
    first.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => rig.standing === 1);
    const second = rig.restarted();
    await until(() => second.items[0].phase === 'ok');
    assert.deepStrictEqual(rig.reads, ['/a/film.bin 0']);
    assert.strictEqual(rig.dates['/b/film.bin'], rig.dates['/a/film.bin']);
});

test('what is over stays on the list over a restart, with what it left out, until it is cleared', async function (t) {
    const rig = rig_make(t, {'/a/one.txt': 'one'});
    const first = queue_make(rig);
    first.add({disk: 'nas', path: '/a/one.txt'}, {disk: 'laptop', dir: '/b'});
    first.add({disk: 'nas', path: '/a/none.txt'}, {disk: 'laptop', dir: '/b'});
    await until(() => first.items.every(v => ['ok', 'error'].includes(v.phase)));
    const second = rig.restarted();
    assert.deepStrictEqual(second.items, first.items.map(v => Object.assign({}, v, {piece: null})));
    assert.match(second.items[1].said, /^ENOENT: /);
    assert.strictEqual(rig.reads.length, 1);
    second.clear();
    assert.deepStrictEqual(fs.readdirSync(rig.dir).filter(v => v !== 'queue.json'), []);
    assert.deepStrictEqual(rig.restarted().items, []);
});

// A server that is killed leaves a file whole or as it was before; what else may come to a file,
// a full disk, a hand, a copy of the folder put back, stops no server from starting
test('a kept file that is cut, missing or not what it should be costs that copy alone, and is said', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghijklmnopqrstuvwxyz0123456789', '/a/next.txt': 'the next one'});
    rig.stand_at('/a/film.bin', 20);
    const first = queue_make(rig);
    const film = first.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    const next = first.add({disk: 'nas', path: '/a/next.txt'}, {disk: 'laptop', dir: '/b'});
    await until(() => (rig.standing === 1) && (next.size !== null));
    const kept = Object.fromEntries(fs.readdirSync(rig.dir).map(v => [v, fs.readFileSync(path.join(rig.dir, v), 'utf8')]));
    const whole = kept[`${film.id}.json`];
    const good = JSON.parse(whole);

    // A server started on a folder that holds the same but for what is said of it
    function started_on(files) {
        const other = rig_make(t, rig.files);
        fs.mkdirSync(other.dir);
        for (const [name, text] of Object.entries(Object.assign({}, kept, files))) {
            fs.writeFileSync(path.join(other.dir, name), text);
        }
        return Object.assign(other, {queue: other.restarted({disk_of: () => null})});
    }

    for (const text of [
        whole.slice(0, whole.length/2),
        '',
        'null',
        '[]',
        '{}',
        JSON.stringify(Object.assign({}, good, {from: null})),
        JSON.stringify(Object.assign({}, good, {to: {disk: 'laptop'}})),
        JSON.stringify(Object.assign({}, good, {phase: 'flying'})),
        JSON.stringify(Object.assign({}, good, {received: -1})),
        JSON.stringify(Object.assign({}, good, {received: '20'})),
        JSON.stringify(Object.assign({}, good, {left: {names: [null]}})),
        JSON.stringify(Object.assign({}, good, {piece: {id: 7}})),
        JSON.stringify(Object.assign({}, good, {walk: {at: 'x'}})),
    ]) {
        const other = started_on({[`${film.id}.json`]: text});
        assert.deepStrictEqual(other.queue.items.map(v => v.name), ['next.txt'], text);
        assert.deepStrictEqual(other.log.filter(v => v.event === 'transfers_read_error').map(v => v.fields.file), [`${film.id}.json`], text);
        assert.strictEqual(fs.existsSync(path.join(other.dir, `${film.id}.json`)), false, 'it is not said again at the next start');
    }

    // The queue's own word lost, the copies are all there, and go on
    const unsaid = started_on({'queue.json': '{"paus'});
    assert.deepStrictEqual([unsaid.queue.items.length, unsaid.queue.paused], [2, false]);
    assert.strictEqual(started_on({'queue.json': '{"paused": true}'}).queue.paused, true);
});

test('with nothing kept the queue is empty, and with nowhere to keep it the copies go on and it is said once', async function (t) {
    const rig = rig_make(t, {'/a/film.bin': 'abcdefghijklmnopqrstuvwxyz0123456789'});
    const first = queue_make(rig);
    assert.deepStrictEqual([first.items, first.paused, rig.log], [[], false, []], 'a first start says nothing');

    const other = rig_make(t, rig.files);
    fs.writeFileSync(other.dir, 'a file where the folder goes');
    const queue = queue_make(other);
    assert.deepStrictEqual([queue.items, other.log[0].event], [[], 'transfers_read_error']);
    const item = queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => item.phase === 'ok');
    assert.strictEqual(other.laptop['/b/film.bin'], rig.files['/a/film.bin']);
    assert.strictEqual(other.log.filter(v => v.event === 'transfers_keep_error').length, 1);
});

// The folder says where a copy writes on another machine: a walk read back is held to what one
// from a machine is, and what is not of the store is not its to take away
test('a kept walk that is cut or names a path outside the folder is dropped, and the folder is walked again', async function (t) {
    function lines_of(steps) {
        return steps.map(v => JSON.stringify(v)).join('\n');
    }

    const root = {kind: 'root'};
    const file = {kind: 'file', file: {path: 'big.bin', size: 30, mode: 420}};
    for (const text of [
        lines_of([root, file]),
        lines_of([root, file, {end: 3}]),
        `${lines_of([root, file])}\n{"kind":"fi`,
        lines_of([root, {kind: 'file', file: {path: '../../etc/passwd', size: 30}}, {end: 2}]),
        lines_of([root, {kind: 'tar', files: [{path: '/etc/passwd', size: 3}], dirs: [], bytes: 3}, {end: 2}]),
        lines_of([root, {kind: 'dirs', names: ['a/../../b']}, {end: 2}]),
        lines_of([root, {kind: 'links', links: [{path: '../link', target: 'x'}]}, {end: 2}]),
        lines_of([root, {kind: 'shell', line: 'true'}, {end: 2}]),
        lines_of([root, null, {end: 2}]),
        null,
    ]) {
        const rig = rig_make(t, {'/a/set/big.bin': 'a file bigger than a tar takes'});
        rig.stand_at('/a/set/big.bin', 10);
        const first = queue_make(rig, {small_bytes: 5});
        first.add({disk: 'nas', path: '/a/set'}, {disk: 'laptop', dir: '/b'});
        await until(() => rig.standing === 1);
        const walk_file = path.join(rig.dir, `${first.items[0].id}.walk`);
        if (text === null) {
            fs.rmSync(walk_file);
        }
        else {
            fs.writeFileSync(walk_file, `${text}\n`);
        }
        fs.writeFileSync(path.join(rig.dir, 'aaaaaaaaaaaaaaaa.walk'), 'of no copy');
        fs.writeFileSync(path.join(rig.dir, 'aaaaaaaaaaaaaaaa.json.new'), 'cut');
        fs.writeFileSync(path.join(rig.dir, 'notes.txt'), 'somebody\'s own');
        const second = rig.restarted({small_bytes: 5});
        assert.deepStrictEqual(fs.readdirSync(rig.dir).filter(v => /^(a{16}|notes)/.test(v)), ['notes.txt']);
        await until(() => second.items[0].phase === 'ok');
        assert.deepStrictEqual(rig.laptop, {'/b/set/big.bin': 'a file bigger than a tar takes'}, text);
        assert.strictEqual(rig.walks, 2);
        assert.strictEqual(rig.log.filter(v => v.event === 'transfer_walk_error').length, 1, text);
    }
});

test('what is kept of the copies is the host\'s alone to read, and holds paths and nothing more', async function (t) {
    const rig = rig_make(t, {'/a/set/big.bin': 'a file bigger than a tar takes'});
    rig.stand_at('/a/set/big.bin', 10);
    const first = queue_make(rig, {small_bytes: 5});
    first.add({disk: 'nas', path: '/a/set'}, {disk: 'laptop', dir: '/b'});
    await until(() => rig.standing === 1);
    first.pause();
    assert.strictEqual(fs.statSync(rig.dir).mode & 0o777, 0o700);
    const names = fs.readdirSync(rig.dir);
    assert.deepStrictEqual(names.map(v => v.replace(/^[0-9a-f]{16}/, 'id')).sort(), ['id.json', 'id.walk', 'queue.json']);
    assert.deepStrictEqual(names.map(v => fs.statSync(path.join(rig.dir, v)).mode & 0o777), [0o600, 0o600, 0o600]);
});

// Two disks held in memory, nas with `files` on it and laptop with none, and a folder for what is
// kept of the copies. stand_at(what, at) makes one call never answer, as a server killed in it
// never hears: the part of a file that begins at `at`, a tar or a finish once. restarted() is the
// queue of a server started again: over the same disks and the same folder.
function rig_make(t, files, links)
{
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-transfers-'));
    t.after(() => fs.rmSync(base, {recursive: true, force: true}));
    const stands = [];
    const log = [];
    return {
        dir: path.join(base, 'transfers'),
        files,
        // When a file was written, by its path, where a test says it
        dates: {},
        links: (links === undefined) ? [] : links,
        laptop: {},
        parts: {},
        reads: [],
        made: [],
        walks: 0,
        log,
        standing: 0,
        stand_at: function (what, at) {
            stands.push(`${what} ${at}`);
        },
        stood: function (what, at) {
            const found = stands.indexOf(`${what} ${at}`);
            if (found === -1) {
                return null;
            }
            stands.splice(found, 1);
            this.standing++;
            return new Promise(function () {});
        },
        said: function (events) {
            return log.filter(v => events.includes(v.event)).map(v => [v.event, (v.fields.path === undefined) ? v.fields : v.fields.path]);
        },
        restarted: function (options) {
            return queue_make(this, options);
        },
    };
}

function queue_make(rig, options)
{
    const asked = (options === undefined) ? {} : options;
    function log(event, fields) {
        rig.log.push({event, fields});
        if (asked.seen !== undefined) {
            asked.seen();
        }
    }
    return transfer_queue({
        disk_of: (asked.disk_of !== undefined) ? asked.disk_of : function (name, within) {
            return (name === 'nas') ? nas_make(rig) : laptop_make(rig, within);
        },
        log,
        store: transfer_store(rig.dir, log),
        part_bytes: PART_BYTES,
        small_bytes: asked.small_bytes,
    });
}

function nas_make(rig)
{
    return {
        can: () => true,
        stat: async function (asked) {
            if (rig.files[asked] !== undefined) {
                return {kind: 'file', size: rig.files[asked].length, mtime_ms: rig.dates[asked], mode: 0o644};
            }
            if (Object.keys(rig.files).some(v => v.startsWith(`${asked}/`))) {
                return {kind: 'dir', size: 0};
            }
            throw new Error(`ENOENT: no such file, stat '${asked}'`);
        },
        read: function (asked, range) {
            rig.reads.push(`${asked} ${range.start}`);
            return stream.Readable.from([Buffer.from(rig.files[asked].slice(range.start, range.end + 1))]);
        },
        tar: (dir, names) => stream.Readable.from([Buffer.from(JSON.stringify({dir, names}))]),
        tree: function (dir) {
            rig.walks++;
            const lines = Object.keys(rig.files).map(v => ({type: 'file', path: v.slice(dir.length + 1), size: rig.files[v].length, mode: 0o644}));
            const links = rig.links.map(v => Object.assign({type: 'link'}, v));
            return stream.Readable.from(lines.concat(links, [{type: 'end'}]).map(v => Buffer.from(`${JSON.stringify(v)}\n`)));
        },
    };
}

// Kept within `root`, a path is told from there, as an agent resolves it
function laptop_make(rig, root)
{
    function full(asked) {
        return (root === undefined) ? asked : path.posix.join(root, asked);
    }
    return {
        can: () => true,
        stat: async function (asked) {
            const text = rig.laptop[full(asked)];
            if (text === undefined) {
                throw new Error('ENOENT: no such file');
            }
            return {kind: 'file', size: text.length, mtime_ms: (rig.dates[full(asked)] === undefined) ? Date.now() : rig.dates[full(asked)]};
        },
        mkdir: async function (asked) {
            if (path.posix.normalize(asked) !== '.') {
                rig.made.push(`mkdir ${path.posix.normalize(asked)}`);
            }
        },
        part_stat: async function (dir, name, id) {
            return {received: (rig.parts[id] === undefined) ? 0 : rig.parts[id].length};
        },
        part_write: async function (dir, name, id, offset, source) {
            const files = Object.keys(rig.files).filter(v => v.endsWith(`/${name}`));
            if (rig.stood(files[0], offset) !== null) {
                // Cut by Pause or Cancel, as the agent's stream is
                await new Promise(function (resolve, reject) {
                    source.on('error', reject);
                });
            }
            const text = Buffer.concat(await source.toArray()).toString();
            rig.parts[id] = ((rig.parts[id] === undefined) ? '' : rig.parts[id]).slice(0, offset) + text;
            return {received: rig.parts[id].length};
        },
        part_finish: async function (dir, name, id, size, mode, mtime_ms) {
            const landed = full(path.posix.join(dir, name));
            rig.laptop[landed] = rig.parts[id];
            if (mtime_ms !== null) {
                rig.dates[landed] = mtime_ms;
            }
            delete rig.parts[id];
            rig.made.push(`part ${name}`);
            await rig.stood('finish', 1);
            return {path: landed};
        },
        part_remove: async function (dir, name, id) {
            delete rig.parts[id];
        },
        write_tar: async function (dir, source) {
            const asked = JSON.parse(Buffer.concat(await source.toArray()).toString());
            rig.made.push(`tar ${asked.names.join(' ')}`);
            await rig.stood('tar', 1);
            for (const name of asked.names) {
                rig.laptop[full(path.posix.join(dir, name))] = rig.files[`${asked.dir}/${name}`];
            }
        },
        link_create: async function (asked) {
            rig.made.push(`link ${path.posix.basename(asked)}`);
        },
    };
}

async function until(ready)
{
    const deadline = Date.now() + 10000;
    while (ready() === false) {
        assert.ok(Date.now() < deadline, 'the condition never came true');
        await timers.setTimeout(10);
    }
}
