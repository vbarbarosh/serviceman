const EventEmitter = require('events');
const assert = require('assert');
const node_module = require('module');
const path = require('path');
const stream = require('stream');
const test = require('node:test');
const timers = require('timers/promises');
const transfer_queue = require('../server/transfer_queue');
const url = require('url');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PART_BYTES = 10;

// The component imports the host's table from its own base, '../../data_table.js', which a
// browser reads at the page's root: here, from serviceman's page
const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = url.pathToFileURL(path.join(__dirname, '..', 'ui')).href;
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(UI)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        return next(specifier, context);
    },
});
// Its uploads ask the window before it closes, from the moment they are loaded
globalThis.addEventListener = function () {};

// A way between two disks that opens and then carries nothing looks alive, and the disk that
// waits on it goes on saying so: it is cut as a link that stands still is, and the rest of the
// copy does not wait on it once more for every part
test('a copy whose straight way stands still goes on through its host, and does not ask the straight way again', async function (t) {
    const rig = rig_make(function (source, had, heard) {
        const saying = setInterval(() => heard({read: 4, taken: 4, whole: false, now: null}), 20);
        t.after(() => clearInterval(saying));
        return never();
    });
    const item = rig.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => item.phase === 'retrying');
    assert.match(item.said, /^nothing moved for /);
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual(rig.landed, [rig.film]);
    assert.deepStrictEqual([rig.fetches.length, item.way], [1, 'serviceman']);
    assert.match(item.way_why, /^nothing moved for \d+s on the way from nas to laptop$/);
    assert.deepStrictEqual(rig.log.filter(v => v.event === 'transfer_stalled').map(v => v.fields.way), ['straight']);
});

test('a part whose straight way broke is carried on by the host from where the disk says it stands', async function () {
    const rig = rig_make(async function (source, had) {
        // Half of the first part came, then the way broke
        rig.write(had, rig.film.slice(had, had + 4));
        return {said: {received: had + 4}, lost: 'read ECONNRESET'};
    });
    const item = rig.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual(rig.landed, [rig.film]);
    assert.deepStrictEqual(rig.reads, [4, 18, 32], 'each from where the part before it broke');
    assert.strictEqual(item.way_why, 'the way from nas to laptop broke: read ECONNRESET');
});

// The bytes pass the host by, and which of the two disks a copy that stands waits for is still
// said: the one that fetches says how far it is again and again, so once it is silent it is the
// one that stands
test('a copy on its straight way says which of the two disks it waits for', async function () {
    let says = null;
    const rig = rig_make(function (source, had, heard) {
        says = heard;
        return never();
    }, {stall_ms: 4000});
    const item = rig.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => says !== null);
    const waits = [];
    for (const [read, taken, whole] of [[0, 0, false], [4, 0, false], [4, 4, false], [10, 4, true], [10, 10, true]]) {
        says({read, taken, whole, now: null});
        waits.push(item.waits_for);
    }
    assert.deepStrictEqual(waits, ['nas', 'laptop', 'nas', 'laptop', 'laptop']);

    const other = rig_make(function (source, had, heard) {
        says = heard;
        return never();
    }, {stall_ms: 4000});
    const silent = other.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    says = null;
    await until(() => says !== null);
    const saying = setInterval(() => says({read: 4, taken: 4, whole: false, now: null}), 100);
    await timers.setTimeout(1500);
    clearInterval(saying);
    assert.strictEqual(silent.waits_for, 'nas', 'it says it has nothing to write');
    await until(() => silent.waits_for === 'laptop');
    assert.strictEqual(silent.phase, 'copying');
});

// To hear that nobody answers may take seconds, and a part is a second or two of a copy
test('a disk that does not answer the other is asked again after more and more parts, and the copy waits for none of it', async function () {
    const rig = rig_make(async function () {
        throw Object.assign(new Error('192.0.2.7:7303: no answer within 3 s'), {code: 'EPEERAWAY'});
    }, {part_bytes: 3});
    const phases = new Set();
    const item = rig.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(function () {
        phases.add(item.phase);
        return item.phase === 'ok';
    });
    assert.deepStrictEqual(rig.landed, [rig.film]);
    assert.deepStrictEqual(rig.fetches.map(v => v.read.start), [0, 6, 18, 42], 'after one part, three, seven');
    assert.strictEqual(phases.has('retrying'), false);
    assert.deepStrictEqual([item.way, item.way_why], ['serviceman', 'laptop does not reach nas at 192.0.2.7:7303: no answer within 3 s']);
    assert.strictEqual(rig.log.filter(v => v.event === 'transfer_way').length, 1);
});

// What a copy opened on a disk is shut with every try, and its secret is its own and new; none
// of it is where a page or a log could show it
test('a copy opens the disk it comes from once a try, with a secret nothing shows, and shuts it when the try is over', async function () {
    let failed = false;
    const rig = rig_make(async function (source, had) {
        if ((had === 20) && (failed === false)) {
            failed = true;
            throw new Error('the disk went away');
        }
        rig.write(had, rig.film.slice(source.read.start, source.read.end + 1));
        return {said: {received: source.read.end + 1}};
    });
    const item = rig.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual(rig.landed, [rig.film]);
    assert.deepStrictEqual(rig.grants.map(v => `${v.what} ${v.path || ''}`.trim()), ['open /a/film.bin', 'close', 'open /a/film.bin', 'close']);
    const secrets = rig.grants.filter(v => v.what === 'open').map(v => v.secret);
    assert.match(secrets[0], /^[0-9a-f]{64}$/);
    assert.notStrictEqual(secrets[0], secrets[1]);
    assert.deepStrictEqual(rig.fetches.map(v => v.secret), [secrets[0], secrets[0], secrets[0], secrets[1], secrets[1], secrets[1]]);
    assert.deepStrictEqual(rig.fetches[0].read, {path: '.', start: 0, end: 9}, 'the file itself, as the disk opened it');
    assert.deepStrictEqual(rig.fetches[0].peer, {addresses: ['192.0.2.7'], port: 7303});
    const shown = JSON.stringify([rig.queue.items, rig.log]);
    assert.strictEqual(secrets.some(v => shown.includes(v)), false);
    assert.deepStrictEqual(rig.reads, [], 'nothing went through the host');
});

test('a copy that may not go straight says why and opens nothing; without a word of its host of straight ways it says none', async function () {
    const refused = rig_make(never, {straight: {peer: null, why: 'nas\'s agent is older than straight copies: update it'}});
    const item = refused.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    assert.deepStrictEqual([item.way, item.way_why], [null, '']);
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual([item.way, item.way_why, refused.grants, refused.fetches], ['serviceman', 'nas\'s agent is older than straight copies: update it', [], []]);
    assert.strictEqual(refused.log.filter(v => v.event === 'transfer_way').length, 1, 'said once, not at every part');

    const plain = rig_make(never, {straight: null});
    const other = plain.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => other.phase === 'ok');
    assert.deepStrictEqual([other.way, other.way_why], [null, '']);
});

// A copy given up or paused while the disk is still opening it: nothing is fetched after
test('a copy cancelled while the disk opens it fetches nothing, and what was opened is shut', async function () {
    const rig = rig_make(never);
    let opened = null;
    rig.nas.copy_grant = function (id, secret, path) {
        rig.grants.push({what: 'open', id, secret, path});
        return new Promise(function (resolve) {
            opened = resolve;
        });
    };
    const item = rig.queue.add({disk: 'nas', path: '/a/film.bin'}, {disk: 'laptop', dir: '/b'});
    await until(() => opened !== null);
    rig.queue.cancel(item.id);
    opened({});
    await until(() => item.phase === 'cancelled');
    assert.deepStrictEqual([rig.fetches, rig.grants.map(v => v.what)], [[], ['open', 'close']]);
});

test('the page says which way a copy goes, and why not straight; of a copy within one machine it says nothing', async function () {
    assert.deepStrictEqual(await facts_read({way: 'straight', way_why: ''}), ['Time left about 10s', 'Files left 1 (2.0KB)', 'Route straight, machine to machine']);
    assert.strictEqual((await facts_read({way: 'serviceman', way_why: 'laptop does not reach server at 192.0.2.7:7303: no answer within 3 s'}))[2], 'Route through serviceman: laptop does not reach server at 192.0.2.7:7303: no answer within 3 s');
    assert.strictEqual((await facts_read({way: 'serviceman', way_why: ''}))[2], 'Route through serviceman');
    assert.strictEqual((await facts_read({way: null, way_why: ''}))[2], 'Route …');
    assert.strictEqual((await facts_read({way: 'straight', way_why: '', to: {disk: 'server', dir: '/srv/b'}})).length, 2);
});

// Two disks, a file of 45 bytes on the one, and a queue that may send it straight. fetched(source,
// had, heard) is what the disk copied to does when asked to fetch a part: it answers what that
// disk says at the end; straight, what the host says of the straight way, null for a host that
// says nothing of one.
function rig_make(fetched, {straight = {peer: {addresses: ['192.0.2.7'], port: 7303}, why: ''}, part_bytes = PART_BYTES, stall_ms = 200} = {})
{
    let part = '';
    const film = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHI';
    const landed = [];
    const log = [];
    const grants = [];
    const fetches = [];
    const reads = [];
    function write(at, text) {
        part = part.slice(0, at) + text;
    }
    const nas = {
        stat: async function () {
            return {kind: 'file', size: film.length, mode: 0o644};
        },
        read: function (asked, range) {
            reads.push(range.start);
            return stream.Readable.from([Buffer.from(film.slice(range.start, range.end + 1))]);
        },
        copy_grant: async function (id, secret, path) {
            grants.push({what: 'open', id, secret, path});
        },
        copy_grant_end: async function (id) {
            grants.push({what: 'close', id});
        },
    };
    const laptop = {
        stat: async function () {
            throw new Error('ENOENT: no such file');
        },
        part_stat: async function () {
            return {received: part.length};
        },
        part_write: async function (dir, name, id, offset, source) {
            write(offset, Buffer.concat(await source.toArray()).toString());
            return {received: part.length};
        },
        part_fetch: function (source, dir, name, id, offset, heard) {
            const cuts = new EventEmitter();
            const cut = new Promise(function (resolve, reject) {
                cuts.on('cut', reject);
            });
            fetches.push(source);
            return {answer: Promise.race([cut, fetched(source, offset, heard)]), destroy: v => cuts.emit('cut', v)};
        },
        part_finish: async function (dir, name) {
            landed.push(part);
            return {path: `${dir}/${name}`};
        },
        part_remove: async function () {
            return {};
        },
    };
    const options = {
        disk_of: function (name) {
            return (name === 'nas') ? nas : laptop;
        },
        log: function (event, fields) {
            log.push({event, fields});
        },
        part_bytes,
        stall_ms,
    };
    if (straight !== null) {
        options.straight_of = function () {
            return straight;
        };
    }
    return {film, landed, log, grants, fetches, reads, nas, write, queue: transfer_queue(options)};
}

// The facts under the graph of a folder on its way to the laptop, half its 4 KB in after 10 s
async function facts_read(over)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const item = Object.assign({id: 'a1', from: {disk: 'server', path: '/srv/kit'}, to: {disk: 'laptop', dir: '/srv'}, name: 'kit', kind: 'dir', size: 4096, files: 2, files_done: 1, left: {links: 0, others: 0, unread: 0, names: []}, received: 2048, began_at: 0, ms: 10000, samples: [], now: null, still_ms: 0, waits_for: 'laptop', phase: 'copying', said: '', wait_s: 0, path: null}, over);
    const page = Object.assign({}, file_manager, {
        data: function () {
            return Object.assign(file_manager.data.call(this), {transfer_items: [item]});
        },
    });
    const text = await renderToString(createSSRApp(page, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'server', targets: [{value: 'server', label: 'Server'}, {value: 'laptop', label: 'Laptop'}]}));
    const facts = /<div class="fm-facts">(.*?)<\/div>/s.exec(text)[1];
    return facts.split('</span>').map(v => v.replace(/<[^>]*>/g, '').trim()).filter(v => (v !== ''));
}

function never()
{
    return new Promise(function () {});
}

async function until(ready)
{
    const deadline = Date.now() + 10000;
    while (ready() === false) {
        assert.ok(Date.now() < deadline, 'the condition never came true');
        await timers.setTimeout(10);
    }
}
