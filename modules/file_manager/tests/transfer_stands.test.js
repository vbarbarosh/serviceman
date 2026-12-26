const assert = require('assert');
const file_manager_transfers_serve = require('../server/file_manager_transfers_serve');
const node_module = require('module');
const path = require('path');
const stream = require('stream');
const test = require('node:test');
const transfer_queue = require('../server/transfer_queue');
const url = require('url');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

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

// One after the other, each waiting for the answer to the one before, 5000 links to a machine 40
// ms away were more than three minutes with no byte moving, under the name of the folder made last
test('a folder\'s links go many at a time, and the copy says which it is at and how many are made', async function (t) {
    const links = links_of(500);
    const kit = disk_of_kit({links});
    const far = disk_far({answer_ms: 20});
    const {queue, item} = copy_start(t, kit, far);
    const seen = [];
    await until(function () {
        if ((item.now !== null) && (item.now.unit === 'link')) {
            seen.push(Object.assign({}, item.now));
        }
        return (item.phase !== 'copying') && (item.phase !== 'waiting');
    });
    assert.strictEqual(item.phase, 'ok', item.said);
    assert.deepStrictEqual(far.links, Object.fromEntries(links.map(v => [`/srv/kit/${v.path}`, v.target])));
    assert.ok((far.most > 20) && (far.most <= 100), `${far.most} at once`);
    assert.ok(seen.length > 0);
    assert.ok(seen.every(v => /^kit\/lib\/\d+\/link-\d+$/.test(v.label) && (v.size === 500)), JSON.stringify(seen[0]));
    assert.ok(seen.at(-1).done > seen[0].done, 'it counts as they are made');
    assert.strictEqual(item.now.done, 500);
    assert.strictEqual(queue.running, false);

    // Each folder is asked for before the links that stand in it, and once
    const folders = far.asked.filter(v => v.startsWith('mkdir ./lib/'));
    assert.strictEqual(folders.length, new Set(links.map(v => path.posix.dirname(v.path))).size);
    for (const link of links) {
        assert.ok(far.asked.indexOf(`mkdir ./${path.posix.dirname(link.path)}`) < far.asked.indexOf(`link /srv/kit/${link.path}`));
    }
});

test('the empty folders an older agent makes one by one go many at a time too', async function (t) {
    const dirs = Array.from({length: 300}, (_, i) => `out/${i}`);
    const far = disk_far({answer_ms: 20, features: ['folder_copy']});
    const {item} = copy_start(t, disk_of_kit({dirs}), far);
    const seen = [];
    await until(function () {
        if ((item.now !== null) && (item.now.unit === 'folder')) {
            seen.push(item.now);
        }
        return (item.phase === 'ok');
    });
    assert.deepStrictEqual(far.asked.filter(v => v.startsWith('mkdir ./out/')).sort(), dirs.map(v => `mkdir ./${v}`).sort());
    assert.ok((far.most > 20) && (far.most <= 100), `${far.most} at once`);
    assert.ok(seen.every(v => /^kit\/out\/\d+\/$/.test(v.label) && (v.size === 300)), JSON.stringify(seen[0]));
});

test('Pause and Cancel stop a copy among its links, and Resume makes the rest', async function (t) {
    const links = links_of(500);
    const far = disk_far({answer_ms: 30});
    const {queue, item} = copy_start(t, disk_of_kit({links}), far);
    await until(() => Object.keys(far.links).length > 100);
    queue.pause();
    await until(() => item.phase === 'paused');
    const made = Object.keys(far.links).length;
    assert.ok(made < 500);
    await new Promise(v => setTimeout(v, 100));
    assert.strictEqual(Object.keys(far.links).length, made, 'nothing is made while it is paused');
    queue.resume();
    await until(() => item.phase === 'ok');
    assert.strictEqual(Object.keys(far.links).length, 500);

    const other = disk_far({answer_ms: 30});
    const second = copy_start(t, disk_of_kit({links}), other);
    await until(() => Object.keys(other.links).length > 100);
    second.queue.cancel(second.item.id);
    await until(() => second.item.phase === 'cancelled');
    const left = Object.keys(other.links).length;
    await new Promise(v => setTimeout(v, 100));
    assert.deepStrictEqual([left < 500, Object.keys(other.links).length], [true, left]);
});

// The links beside it are asked again after a failure, and it is left out once, not once a try
test('a link that cannot be made is left out by its name, once, whatever the others beside it do', async function (t) {
    const links = links_of(60);
    const far = disk_far({answer_ms: 5});
    const {link_create} = far;
    let failed = false;
    far.link_create = function (asked, target) {
        if (asked === '/srv/kit/lib/0/link-7') {
            return Promise.reject(new Error('link-7 is there already, and is not that link'));
        }
        if ((asked === '/srv/kit/lib/1/link-31') && (failed === false)) {
            failed = true;
            return new Promise((resolve, reject) => setTimeout(reject, 20, new Error('remote laptop did not answer within 15s')));
        }
        return link_create(asked, target);
    };
    const {item} = copy_start(t, disk_of_kit({links}), far);
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual(item.left.names, [{path: 'lib/0/link-7', said: 'link-7 is there already, and is not that link'}]);
    assert.strictEqual(item.said, '1 name could not be copied');
    assert.strictEqual(Object.keys(far.links).length, 59);
});

// The cut destroyed the stream the bytes came from, and a stream that gave its last byte is over:
// its destroy said nothing to anybody. The copy waited for good, every copy behind it too, and
// neither Pause nor Cancel ended it.
for (const kind of ['tar', 'part']) {
    test(`a disk that took a ${kind} whole and never answers: the step is cut, and goes again`, async function (t) {
        const far = disk_far({silent: 1});
        const {item, logged} = copy_start(t, disk_of_kit({files: {'a.txt': 'aaaa'}}), far, {stall_ms: 200, small_bytes: (kind === 'tar') ? 1000 : 1});
        const said = [];
        await until(function () {
            if ((item.phase === 'retrying') && (said.at(-1) !== item.said)) {
                said.push(item.said);
            }
            return item.phase === 'ok';
        });
        assert.deepStrictEqual(said, ['nothing moved for 0s']);
        assert.deepStrictEqual(logged.filter(v => v[0] === 'transfer_stalled').map(v => v[1].step), [kind]);
        assert.deepStrictEqual([far.sent, far.ended], [2, ['nothing moved for 0s']], 'what was sent to the disk is ended there too');
    });

    test(`Cancel and Pause end a ${kind} the disk took whole and never answers`, async function (t) {
        const far = disk_far({silent: 2});
        const {queue, item} = copy_start(t, disk_of_kit({files: {'a.txt': 'aaaa'}}), far, {small_bytes: (kind === 'tar') ? 1000 : 1});
        await until(() => far.taken_whole === 1);
        queue.pause();
        await until(() => item.phase === 'paused');
        queue.resume();
        await until(() => far.taken_whole === 2);
        queue.cancel(item.id);
        await until(() => item.phase === 'cancelled');
        assert.strictEqual(queue.running, false, 'the next copy in line has its turn');
    });
}

// The stream of the first disk stayed open with nobody to hear it: when that machine's link
// dropped too, its error was in nobody's hands, and serviceman stopped
test('a step the disk refuses leaves nothing open on the disk its bytes come from', async function (t) {
    for (const small_bytes of [1000, 1]) {
        const opened = [];
        const kit = disk_of_kit({files: {'a.txt': 'aaaa'}});
        kit.tar = kit.read = function () {
            opened.push(new stream.PassThrough());
            return opened.at(-1);
        };
        const far = disk_far({});
        far.write_tar = far.part_write = async function () {
            throw new Error('remote laptop is offline');
        };
        const {item} = copy_start(t, kit, far, {small_bytes});
        await until(() => item.phase === 'retrying');
        assert.deepStrictEqual(opened.map(v => v.destroyed), [true]);
    }
});

// It said "Speed: 0B/s", the name of the folder made last and "Time left about 1m 22s", for
// minutes: nothing told a copy at work from one that hangs, nor which machine to look at
test('a copy whose bytes stand says for how long, and which of the two disks it waits for', async function (t) {
    const source = new stream.PassThrough();
    const kit = disk_of_kit({files: {'a.txt': 'aaaa'}});
    kit.read = function () {
        return source;
    };
    const far = disk_far({});
    const held = [];
    let whole = false;
    far.part_write = function (dir, name, id, offset, bytes, taken) {
        bytes.on('data', v => held.push(() => taken(v.length)));
        bytes.on('end', function () {
            whole = true;
        });
        return new Promise((resolve, reject) => bytes.on('error', reject));
    };
    const {queue, item} = copy_start(t, kit, far, {small_bytes: 1});
    await until(() => (item.phase === 'copying') && (source.listenerCount('data') > 0));
    const seen = [await view_of(queue)];
    await new Promise(v => setTimeout(v, 60));
    seen.push(await view_of(queue));
    source.write('aa');
    await until(() => held.length === 1);
    seen.push(await view_of(queue));
    held.shift()();
    seen.push(await view_of(queue));
    source.end('aa');
    await until(() => whole);
    held.shift()();
    seen.push(await view_of(queue));
    assert.deepStrictEqual(seen.map(v => v.waits_for), ['server', 'server', 'laptop', 'server', 'laptop'], 'the last: its answer is awaited, all it was sent taken');
    assert.ok((seen[1].still_ms >= 50) && (seen[2].still_ms < 50), JSON.stringify(seen.map(v => v.still_ms)));
    queue.pause();
    await until(() => item.phase === 'paused');
    assert.strictEqual((await view_of(queue)).still_ms, 0, 'a copy paused stands by itself');
});

test('the page says what a copy makes, and once its bytes stand, for how long and what it waits for', async function () {
    const now = {label: 'kit/a.mov', size: 2048, done: 1024};
    assert.deepStrictEqual(await panel_read({now, still_ms: 400}), {line: 'kit/a.mov 1.0KB of 2.0KB', left: 'about 10s'});
    assert.deepStrictEqual(await panel_read({now, still_ms: 12400}), {line: 'kit/a.mov waiting for Laptop · 12s', left: '…'});

    // Its links are no bytes: how long they take is not told by the speed of the files
    const links = {label: 'kit/lib/3/link-1200', size: 5000, done: 1200, unit: 'link'};
    assert.deepStrictEqual(await panel_read({now: links}), {line: 'kit/lib/3/link-1200 1200 of 5000 links', left: '…'});
    assert.deepStrictEqual(await panel_read({now: Object.assign({}, links, {unit: 'folder', size: 1, done: 0})}), {line: 'kit/lib/3/link-1200 0 of 1 folder', left: '…'});
    assert.deepStrictEqual(await panel_read({now: Object.assign({}, links, {done: 5000}), phase: 'ok', received: 4096}), {line: 'kit/lib/3/link-1200 5000 links', left: 'done'});
});

// Copies the kit from one disk to the other, and gives it up when the test is over
function copy_start(t, from, to, options)
{
    const logged = [];
    const queue = transfer_queue(Object.assign({disk_of: v => (v === 'server') ? from : to, log: (event_name, fields) => logged.push([event_name, fields])}, options));
    const item = queue.add({disk: 'server', path: '/srv/media/kit'}, {disk: 'laptop', dir: '/srv'});
    t.after(() => queue.cancel(item.id));
    return {queue, item, logged};
}

// `count` links in folders of 25, as a kit's `lib` or a `node_modules/.bin` has them
function links_of(count)
{
    return Array.from({length: count}, (_, i) => ({path: `lib/${Math.floor(i/25)}/link-${i}`, target: `../../src/${i}`}));
}

// The disk a folder comes from: its files as they are asked for, its empty folders and links
function disk_of_kit({files = {}, dirs = [], links = []})
{
    return {
        can: () => true,
        stat: async () => ({kind: 'dir'}),
        tree: function () {
            const lines = Object.keys(files).map(v => ({type: 'file', path: v, size: files[v].length, mode: 0o644}));
            lines.push(...dirs.map(v => ({type: 'dir', path: v})), ...links.map(v => Object.assign({type: 'link'}, v)), {type: 'end'});
            return stream.Readable.from([Buffer.from(lines.map(v => `${JSON.stringify(v)}\n`).join(''))]);
        },
        tar: () => stream.Readable.from([Buffer.alloc(1024)]),
        read: v => stream.Readable.from([Buffer.from(files[path.posix.basename(v)])]),
    };
}

// The disk a folder goes to, every answer of it answer_ms away: what it was asked for, the links
// it made, how many calls waited for their answer at once. The first `silent` tars or parts it
// takes whole, and never answers; `ended` says how each of those was ended here.
function disk_far({answer_ms = 0, features = ['folder_copy', 'tar_put'], silent = 0})
{
    const out = {asked: [], links: {}, most: 0, sent: 0, taken_whole: 0, ended: []};
    let waiting = 0;
    let received = 0;
    async function answer(asked) {
        out.asked.push(asked);
        out.most = Math.max(out.most, ++waiting);
        await new Promise(v => setTimeout(v, answer_ms));
        waiting--;
    }
    async function bytes_take(source, taken) {
        const held = (++out.sent <= silent);
        source.on('error', e => out.ended.push(e.message));
        const said = new Promise((resolve, reject) => source.on('error', reject));
        const whole = new Promise(function (resolve) {
            source.on('data', v => taken(v.length));
            source.on('end', resolve);
        });
        await Promise.race([whole, said]);
        out.taken_whole++;
        if (held) {
            await said;
        }
    }
    Object.assign(out, {
        can: v => features.includes(v),
        stat: async function () {
            throw new Error('ENOENT');
        },
        mkdir: v => answer(`mkdir ${v}`),
        link_create: async function (asked, target) {
            await answer(`link ${asked}`);
            out.links[asked] = target;
            return {created: true};
        },
        write_tar: (dir, source, taken) => bytes_take(source, taken),
        part_stat: async () => ({received}),
        part_write: async function (dir, name, id, offset, source, taken) {
            await bytes_take(source, taken);
            received = 4;
            return {received};
        },
        part_finish: async () => ({path: 'a.txt'}),
        part_remove: async () => ({}),
    });
    return out;
}

// The first copy as the page is told of it
async function view_of(queue)
{
    const res = {
        writeHead: function () {},
        end: function (text) {
            res.said = JSON.parse(text);
        },
    };
    await file_manager_transfers_serve({method: 'GET', url: '/api/v1/transfers'}, res, {queue, tail: ''});
    return res.said.items[0];
}

// What the panel of a copy to the laptop says, half its 4 KB in after 10 s: the line of what is
// on its way, and the time left
async function panel_read(over)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const item = Object.assign({id: 'a1', from: {disk: 'server', path: '/srv/kit'}, to: {disk: 'laptop', dir: '/srv'}, name: 'kit', kind: 'dir', size: 4096, files: 2, files_done: 1, left: {links: 0, others: 0, unread: 0, names: []}, received: 2048, began_at: 0, ms: 10000, samples: [], now: null, still_ms: 0, waits_for: 'laptop', phase: 'copying', said: '', wait_s: 0, path: null}, over);
    const page = Object.assign({}, file_manager, {
        data: function () {
            return Object.assign(file_manager.data.call(this), {transfer_items: [item]});
        },
    });
    const text = await renderToString(createSSRApp(page, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'server', targets: [{value: 'server', label: 'Server'}, {value: 'laptop', label: 'Laptop'}]}));
    return {line: words_of(/<div class="fm-copy">.*?<\/div>/s.exec(text)[0]), left: words_of(/<b>Time left<\/b>(.*?)<\/span>/s.exec(text)[1])};
}

function words_of(html)
{
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function until(done)
{
    const deadline = Date.now() + 5000;
    while (done() === false) {
        assert.ok(Date.now() < deadline, 'waited 5 s');
        await new Promise(v => setTimeout(v, 5));
    }
}
