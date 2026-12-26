const assert = require('assert');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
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

const MB = 1024**2;

// Two files of 108 bytes left a panel with an empty chart above the list, in every folder, until
// it was closed
test('copies that are over are one line: what was copied, where to, and how much', async function () {
    const two = await copies_read([file_of('plan.txt'), file_of('notes.txt')]);
    assert.match(two.head, /^2 files copied to Laptop\S* ?\S* 216B$/);
    assert.deepStrictEqual(two.folded, ['over', 'said'], 'what drew their way, and the rows under it');

    const one = await copies_read([file_of('plan.txt')]);
    assert.match(one.head, /^plan\.txt copied to Laptop\S* ?\S* 108B$/);

    const folder = await copies_read([file_of('photos', {kind: 'dir', files: 1204, files_done: 1204, size: 300*MB, received: 300*MB})]);
    assert.match(folder.head, /^photos copied to Laptop\S* ?\S* 1,204 files · 300MB$/);

    const both = await copies_read([file_of('photos', {kind: 'dir', files: 3, files_done: 3}), file_of('plan.txt')]);
    assert.match(both.head, /^2 items copied to Laptop\S* ?\S* 4 files · 216B$/);
});

test('one line cannot say what failed, what was stopped or left out: the panel still does', async function () {
    const failed = await copies_read([file_of('plan.txt'), file_of('old.iso', {phase: 'error', said: 'ENOSPC: no space left on device, write', received: 0})]);
    assert.ok(failed.head.includes('1 of 2 files') && failed.head.includes('1 failed'), failed.head);
    assert.ok(failed.text.includes('ENOSPC: no space left on device, write'));
    assert.deepStrictEqual(failed.folded, ['over'], 'the row that says why stays');

    const stopped = await copies_read([file_of('film.mov', {phase: 'cancelled', size: 300*MB, received: 20*MB})]);
    assert.ok(stopped.head.endsWith('0 of 1 file · 20.0MB of 300MB · stopped'), stopped.head);
    assert.deepStrictEqual(stopped.folded, ['over'], 'its graph has no more to say all the same');

    const left = await copies_read([file_of('kit', {kind: 'dir', files: 3, files_done: 3, said: '2 links left out', left: {links: 2, others: 0, unread: 0, names: []}})]);
    assert.strictEqual(left.head.includes('copied to'), false);
    assert.ok(left.text.includes('2 links left out'));
});

test('a copy on its way is drawn whole, and so is one more after those that are over', async function () {
    const going = file_of('film.mov', {phase: 'copying', size: 300*MB, received: 20*MB, now: {label: 'film.mov', size: 300*MB, done: 20*MB}});
    for (const items of [[going], [file_of('plan.txt'), going]]) {
        const said = await copies_read(items);
        assert.deepStrictEqual([said.folded, said.head.includes('copied to')], [[], false]);
    }
});

test('uploads that are over say it the same way', async function () {
    assert.strictEqual((await uploads_read(['plan.txt'])).head, 'plan.txt uploaded 108B');
    const three = await uploads_read(['a.txt', 'b.txt', 'c.txt']);
    assert.strictEqual(three.head, '3 files uploaded 324B');
    assert.deepStrictEqual(three.folded, ['over', 'said']);
});

// A file of 108 bytes copied to the laptop, as the host lists it
function file_of(name, over)
{
    return Object.assign({id: Buffer.from(name).toString('hex'), from: {disk: 'server', path: `/srv/${name}`}, to: {disk: 'laptop', dir: '/home/user/over'}, name, kind: 'file', size: 108, files: null, files_done: 0, left: {links: 0, others: 0, unread: 0, names: []}, received: 108, began_at: 0, ms: 12, samples: [], now: {label: name, size: 108, done: 108}, phase: 'ok', said: '', wait_s: 0, path: `/home/user/over/${name}`}, over);
}

async function copies_read(items)
{
    return await panel_read({transfer_items: items});
}

async function uploads_read(names)
{
    const copies = names.map((v, i) => ({id: i, label: v, size: 108, sent: 108, phase: 'ok', said: '', tries: 1}));
    return await panel_read({queue: {base: '/fs', copies, copying: false, cancelled: false, paused: false, samples: [], note: '', bad: false, landed: names.length, landed_dirs: [], making: null}});
}

// The panel as a person reads it: {head, folded, text}, its head as one line of words, and what of
// it is folded away: over, all that drew the copy on its way; said, the rows under that
async function panel_read(data)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const page = Object.assign({}, file_manager, {
        data: function () {
            return Object.assign(file_manager.data.call(this), data);
        },
    });
    const targets = [{value: 'server', label: 'Server'}, {value: 'laptop', label: 'Laptop'}];
    const text = await renderToString(createSSRApp(page, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'server', targets}));
    const [, classes, panel] = /<div class="card fm-uploads([^"]*)">(.*)/s.exec(text);
    const head = words_of(/<div class="list-head">(.*?)<div class="list-acts">/s.exec(panel)[1]);
    return {head, folded: classes.split(' ').filter(v => (v !== '')), text};
}

function words_of(html)
{
    return html.replace(/<!--.*?-->/gs, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
