const assert = require('assert');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');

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

// A folder opened from the list starts at its top, wherever the one before it was scrolled to:
// the list's own scroll where it scrolls itself (a pane), the page's where the page scrolls it
// (a phone), and nothing moves while its top is in view. The same folder read again, after a
// change in it, stays where it was.
test('a folder opened from the list starts at its top, and the same folder read again stays', async function (t) {
    // Its uploads ask the window before it closes, from the moment they are loaded
    globalThis.addEventListener = function () {};
    t.after(() => delete globalThis.addEventListener);
    const file_manager = (await import('../ui/file_manager.js')).default;
    t.mock.method(globalThis, 'fetch', async function (address) {
        const where = new URL(address, 'http://page').searchParams.get('path');
        const items = (where === '/a') ? [{name: 'deep', kind: 'dir', size: null, mtime_ms: 0}] : [];
        return answer(200, {path: where, items});
    });
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow_y};
    };
    t.after(() => delete globalThis.getComputedStyle);

    // A pane that scrolls itself, scrolled deep: the folder opened from its list is at its top
    const pane = element_of(null, 400);
    const vm = vm_of(file_manager, {base: '/b', start: '', offline: false}, pane);
    await vm.open('/a');
    pane.scrollTop = 1903;
    vm.row_click({name: 'deep', kind: 'dir'});
    await settled();
    assert.deepStrictEqual([vm.path, pane.scrollTop, pane.brought], ['/a/deep', 0, 0]);

    // The same folder read again, as after a delete in it, stays where it was
    pane.scrollTop = 700;
    await vm.open('/a/deep');
    assert.deepStrictEqual([pane.scrollTop, pane.brought], [700, 0]);

    // A page that scrolls the list, its top gone above the page's: the page is brought to it
    const page = {overflow_y: 'auto', parentElement: null, getBoundingClientRect: () => ({top: 52})};
    const listed = element_of(page, -1400);
    const vm2 = vm_of(file_manager, {base: '/b', start: '', offline: false}, listed);
    await vm2.open('/a');
    vm2.row_click({name: 'deep', kind: 'dir'});
    await settled();
    assert.deepStrictEqual([vm2.path, listed.brought], ['/a/deep', 1]);

    // Its top in view, under the head: the page stays as it is
    const shown = element_of(page, 600);
    const vm3 = vm_of(file_manager, {base: '/b', start: '', offline: false}, shown);
    await vm3.open('/a');
    vm3.row_click({name: 'deep', kind: 'dir'});
    await settled();
    assert.deepStrictEqual([vm3.path, shown.brought], ['/a/deep', 0]);
});

// A new folder and a delete reach the disk on a machine's Files, where serviceman passes the
// component its acts on files: the changes it makes are not one of those acts
test('a new folder and a delete reach the disk, with the acts on files passed in', async function (t) {
    globalThis.addEventListener = function () {};
    t.after(() => delete globalThis.addEventListener);
    const file_manager = (await import('../ui/file_manager.js')).default;
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        if ((options !== undefined) && (options.method === 'POST')) {
            asked.push([address, JSON.parse(options.body)]);
            return answer(200, {});
        }
        return answer(200, {path: '/a', items: [{name: 'old.txt', kind: 'file', size: 4, mtime_ms: 0}]});
    });
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow_y};
    };
    t.after(() => delete globalThis.getComputedStyle);

    const acts = [{act: 'browse', label: 'Browse', title: 'Browse the database', names: /\.sqlite$/}];
    const vm = vm_of(file_manager, {base: '/b', start: '', offline: false, acts}, element_of(null, 0));
    await vm.open('/a');
    vm.folder_name = 'new';
    await vm.folder_make();
    assert.deepStrictEqual([asked, vm.act_note, vm.act_bad, vm.folder_name], [[['/b/mkdir', {path: '/a/new'}]], 'Created', false, '']);

    vm.chosen_set(['old.txt']);
    await vm.remove();
    assert.deepStrictEqual(asked.at(-1), ['/b/delete', {path: '/a/old.txt'}]);
    assert.deepStrictEqual([vm.act_note, vm.act_bad], ['Deleted', false]);
});

// A small copy is over before the page ever reads it under way, and one into a new folder lands
// under the folder shown: the list went on without either until it was read by hand
test('what a copy brought shows in the folder it landed in, or under', async function (t) {
    globalThis.addEventListener = function () {};
    t.after(() => delete globalThis.addEventListener);
    t.mock.timers.enable({apis: ['setTimeout']});
    const file_manager = (await import('../ui/file_manager.js')).default;
    const copies = [];
    let lists = 0;

    t.mock.method(globalThis, 'fetch', async function (address) {
        if (address === '/transfers') {
            return answer(200, {items: copies.slice(), paused: false});
        }
        lists++;
        return answer(200, {path: '/a', items: []});
    });
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow_y};
    };
    t.after(() => delete globalThis.getComputedStyle);

    const vm = vm_of(file_manager, {base: '/b', start: '', offline: false, transfers: '/transfers', disk: 'laptop'}, element_of(null, 0));
    vm.reread_timer = null;
    await vm.open('/a');

    async function lists_after(id, disk, dir) {
        copies.push({id, phase: 'ok', from: {disk: 'server', path: '/srv/one.txt'}, to: {disk, dir}});
        lists = 0;
        await vm.transfers_read();
        t.mock.timers.tick(5000);
        await settled();
        return lists;
    }

    assert.strictEqual(await lists_after(1, 'laptop', '/a'), 1);
    assert.strictEqual(await lists_after(2, 'laptop', '/a/new'), 1, 'its folder is new in the one shown');
    assert.strictEqual(await lists_after(3, 'laptop', '/ab'), 0, 'another folder');
    assert.strictEqual(await lists_after(4, 'server', '/a'), 0, 'another machine');
});

// A README is opened to be read: it is drawn, and the editor is made once its text is asked for.
// The one chosen last is how the next file opens
test('a Markdown file opens as it reads, and as its text once that was asked for', async function (t) {
    const kept = new Map();
    globalThis.addEventListener = function () {};
    globalThis.localStorage = {getItem: v => (kept.has(v) ? kept.get(v) : null), setItem: (name, value) => kept.set(name, value)};
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow_y};
    };
    t.after(function () {
        for (const name of ['addEventListener', 'localStorage', 'getComputedStyle']) {
            delete globalThis[name];
        }
    });
    const file_manager = (await import('../ui/file_manager.js')).default;
    const items = [{name: 'README.md', kind: 'file', size: 7, mtime_ms: 0}, {name: 'notes.txt', kind: 'file', size: 7, mtime_ms: 0}, {name: 'book.md', kind: 'file', size: 6*300000, mtime_ms: 0}];
    t.mock.method(globalThis, 'fetch', async function (address) {
        const where = new URL(address, 'http://page').searchParams.get('path');
        if (where === null) {
            const text = address.endsWith('/book.md') ? 'words '.repeat(items[2].size/6) : '# Hello';
            return {ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(text).buffer};
        }
        return ['/a', '/a/docs'].includes(where) ? answer(200, {path: where, items}) : answer(502, {error: 'ENOTDIR: not a directory'});
    });
    const vm = vm_of(file_manager, {base: '/b', start: '', offline: false}, element_of(null, 0));
    const made = [];
    vm.editor_make = async function (text) {
        made.push(text);
        vm.editor = {state: {doc: '# Hello, edited'}, destroy: function () {}};
    };
    await vm.open('/a');
    await vm.file_open(items[0]);
    assert.deepStrictEqual([vm.can_render, vm.is_rendered, vm.rendered_text, made], [true, true, '# Hello', []]);

    // Its text, and back: what was changed in it is drawn
    await vm.click_markdown();
    assert.deepStrictEqual([vm.is_rendered, made], [false, ['# Hello']]);
    vm.click_rendered();
    assert.deepStrictEqual([vm.is_rendered, vm.rendered_text], [true, '# Hello, edited']);
    await vm.click_markdown();
    assert.strictEqual(made.length, 1, 'the editor is kept, with its edits');
    vm.file_close();
    await vm.file_open(items[0]);
    assert.deepStrictEqual([vm.is_rendered, made.length], [false, 2], 'the last one looked at was its text');
    vm.click_rendered();

    // A link of it to another file, and what is no Markdown, or too long to be drawn whole
    vm.link_open('/a/docs/README.md');
    await settled();
    await settled();
    assert.deepStrictEqual([vm.path, vm.open_file.path, vm.is_rendered], ['/a/docs', '/a/docs/README.md', true]);
    assert.deepStrictEqual([vm.path_url('/a/b c.md'), vm.picture_url('/a/b c.png')], ['/b/file/a/b%20c.md', '/b/file/a/b%20c.png']);
    for (const item of items.slice(1)) {
        await vm.file_open(item);
        assert.deepStrictEqual([item.name, vm.can_render, vm.is_rendered], [item.name, false, false]);
    }
});

// The file manager's root as the page lays it out: its top `top` px from the window's, in a box
// that scrolls it (`parent`) or in none; `brought` counts the times it was scrolled into view
function element_of(parent, top)
{
    const out = {scrollTop: 0, brought: 0, overflow_y: 'auto', parentElement: parent, getBoundingClientRect: () => ({top})};
    out.scrollIntoView = function (options) {
        assert.deepStrictEqual(options, {block: 'start'});
        out.brought++;
    };
    return out;
}

// The component's data, its props, its computed parts and its methods on one object, as Vue
// gives them to its template: a name in two of them is Vue's, data over props over the methods
// and the computed parts; $nextTick runs what it is given at once, $emit does nothing
function vm_of(component, props, element)
{
    const out = {$el: element, $emit: function () {}, $nextTick: v => v(), $refs: {}};
    for (const [key, method] of Object.entries(component.methods)) {
        out[key] = method.bind(out);
    }
    for (const [key, computed] of Object.entries(component.computed)) {
        Object.defineProperty(out, key, {get: () => computed.call(out), configurable: true});
    }
    for (const [key, value] of Object.entries(Object.assign({}, props, component.data()))) {
        Object.defineProperty(out, key, {value, writable: true, enumerable: true, configurable: true});
    }
    return out;
}

// What a click started has read and drawn
async function settled()
{
    await new Promise(v => setImmediate(v));
}

function answer(status, body)
{
    return {ok: (status < 400), status, json: async () => body};
}
