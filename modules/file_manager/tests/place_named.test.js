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
// Its uploads ask the window before it closes, from the moment they are loaded
globalThis.addEventListener = function () {};

// A machine by its folders: what is in each, '<name>/' for a folder in it; one that is null is
// there and may not be opened
const FOLDERS = {
    '/': ['home/', 'root/', 'swap.img'],
    '/home': ['user/'],
    '/home/user': ['media/', '.cache.bin'],
    '/home/user/media': ['talk-1.mkv', 'talk-2.mkv'],
    '/root': null,
};

// The address of a file ended in "ENOTDIR: not a directory", and in the folder above with "is not
// there" over the very file
test('a path of a file opens its folder with the file ticked and in view', async function (t) {
    const {vm, asked, rows} = await files_open(t, '/home/user/media/talk-2.mkv');
    assert.deepStrictEqual([vm.path, vm.chosen_names, vm.act_note], ['/home/user/media', ['talk-2.mkv'], '']);
    assert.deepStrictEqual(asked, ['/home/user/media/talk-2.mkv', '/home/user/media']);
    assert.deepStrictEqual(rows, ['tbody tr.chosen in the middle']);
    const root = await files_open(t, '/swap.img');
    assert.deepStrictEqual([root.vm.path, root.vm.chosen_names, root.vm.act_note], ['/', ['swap.img'], '']);
});

test('the file is shown whatever the list was narrowed to', async function (t) {
    const {vm} = await files_open(t, '/home/user/.cache.bin');
    assert.deepStrictEqual([vm.chosen_names, vm.show_dot_files], [['.cache.bin'], true]);
    vm.filter = 'cache';
    await vm.open_nearest('/home/user/media/talk-1.mkv');
    assert.deepStrictEqual([vm.path, vm.chosen_names, vm.filter], ['/home/user/media', ['talk-1.mkv'], '']);
});

// Chosen in one folder, the dot files were hidden again in the next one, on the next machine and
// after a reload: it is one choice, kept in the browser. A dot file led to by its path is shown and
// chooses nothing
test('the dot files, once chosen, are shown in every list until they are hidden again', async function (t) {
    const kept = {};
    globalThis.localStorage = {getItem: v => ((kept[v] === undefined) ? null : kept[v]), setItem: (name, value) => (kept[name] = value)};
    t.after(() => delete globalThis.localStorage);
    const dot_files = (await import(url.pathToFileURL(path.join(PUBLIC, 'dot_files.js')).href)).default;
    t.after(() => (dot_files.shown = false));
    const led = await files_open(t, '/home/user/.cache.bin');
    const other = await files_open(t, '/home/user');
    assert.deepStrictEqual([led.vm.show_dot_files, other.vm.show_dot_files, kept], [true, false, {}]);
    other.vm.click_dot_files();
    assert.deepStrictEqual([other.vm.items_shown.map(v => v.name), kept], [['media', '.cache.bin'], {'serviceman.dot_files': 'true'}]);
    const next = await files_open(t, '/home');
    assert.strictEqual(next.vm.show_dot_files, true, 'in a list opened after it');

    // Hidden in the list a dot file was led to, they are hidden there as well
    led.vm.click_dot_files();
    assert.deepStrictEqual([led.vm.show_dot_files, next.vm.show_dot_files, kept], [false, false, {'serviceman.dot_files': 'false'}]);
});

// In a long folder only the rows near the view are on the page, and a file far down has none yet:
// the table draws it, by columns as wide as the longest names ask for
test('a file named in a long folder is drawn before it is brought into view', async function (t) {
    const {vm, rows} = await files_open(t, '/');
    assert.deepStrictEqual(vm.rows_widest.map(v => [v.kind, v.name]), [['dir', 'home'], ['file', 'swap.img']]);
    vm.$refs.list = {row_draw: async v => rows.push(`${v} drawn`)};
    await vm.open_nearest('/home/user/media/talk-2.mkv');
    assert.deepStrictEqual(rows, ['talk-2.mkv drawn', 'tbody tr.chosen in the middle']);
});

// It said "/root is not there" over a list with root in it
test('a folder that may not be opened is said to be there, and one that is missing is not', async function (t) {
    const root = await files_open(t, '/root');
    assert.deepStrictEqual([root.vm.path, root.vm.act_note, root.vm.act_bad], ['/', '/root may not be opened as user: the folder it is in is shown', true]);
    assert.deepStrictEqual(root.vm.chosen_names, []);
    const deeper = await files_open(t, '/root/.ssh/config');
    assert.strictEqual(deeper.vm.act_note, '/root may not be opened as user: the folder it is in is shown');
    const missing = await files_open(t, '/home/user/old/photos');
    assert.deepStrictEqual([missing.vm.path, missing.vm.act_note], ['/home/user', '/home/user/old/photos is not there: the nearest folder on its way is shown']);
});

// Back changed the address, and the list stayed in the folder it was in; and the way to a file
// left a step at the file's own address, which Back came to and was sent on from again
test('a place named takes the place of its step in the address, and a folder walked to is one more', async function (t) {
    const {vm, said, start_set} = await files_open(t, '/home/user/media/talk-1.mkv');
    assert.deepStrictEqual(said.splice(0), [['path', '/home/user/media', true]]);
    vm.go('/home/user');
    await settled();
    assert.deepStrictEqual(said.splice(0), [['path', '/home/user', false]]);

    // The host's Back: the address before this one
    await start_set('/home/user/media');
    assert.deepStrictEqual([vm.path, said], ['/home/user/media', [['path', '/home/user/media', true]]]);
});

// A typo in it was answered "ENOENT: no such file or directory, scandir …", and a file "ENOTDIR"
test('a path typed by hand is looked for the same way, and is a step of its own', async function (t) {
    const {vm, said} = await files_open(t, '/home');
    said.length = 0;
    vm.typed = '/home/user/media/talk-1.mkv';
    vm.typed_open();
    await settled();
    assert.deepStrictEqual([vm.path, vm.chosen_names, said], ['/home/user/media', ['talk-1.mkv'], [['path', '/home/user/media', false]]]);
    vm.typed = '/home/user/medai';
    vm.typed_open();
    await settled();
    assert.deepStrictEqual([vm.path, vm.act_note], ['/home/user', '/home/user/medai is not there: the nearest folder on its way is shown']);
});

// The tab is kept as it stands while another is open, so a link into it found the folder it was
// left in
test('a place named while the list is kept aside is gone to, and its own walks are not read again', async function (t) {
    const {vm, asked, start_set} = await files_open(t, '/home');
    asked.length = 0;
    await start_set('/home/user/media/talk-1.mkv');
    assert.deepStrictEqual([vm.path, vm.chosen_names], ['/home/user/media', ['talk-1.mkv']]);
    assert.strictEqual(asked.length, 2);
    await start_set('/home/user/media');
    assert.strictEqual(asked.length, 2, 'the folder shown is what the list says of itself');
    assert.deepStrictEqual(vm.chosen_names, ['talk-1.mkv']);
});

// The first Back's folder was still being read, so the second went nowhere, and the answer then
// wrote its own folder into the address
test('of two places named one right after the other, the last is where the list is', async function (t) {
    const {vm, said, start_set} = await files_open(t, '/home/user/media');
    said.length = 0;
    const first = start_set('/home/user/old');
    const second = start_set('/home');
    await Promise.all([first, second]);
    assert.deepStrictEqual([vm.path, vm.busy, vm.act_note, said], ['/home', false, '', [['path', '/home', true]]]);

    // A folder clicked meanwhile gives way as well
    said.length = 0;
    vm.go('/home/user');
    await start_set('/');
    assert.deepStrictEqual([vm.path, said], ['/', [['path', '/', true]]]);
});

test('a file with changes not saved is asked about before the place named is gone to', async function (t) {
    const {vm, said, start_set} = await files_open(t, '/home/user/media');
    Object.assign(vm, {open_file: {name: 'notes.txt'}, dirty: true, editor_destroy: function () {}});
    await start_set('/home/user/media/talk-1.mkv');
    assert.deepStrictEqual([vm.edit_ask, vm.dirty, vm.chosen_names], ['leave', true, []], 'nothing is lost');
    vm.discard('leave');
    await settled();
    assert.deepStrictEqual([vm.open_file, vm.path, vm.chosen_names], [null, '/home/user/media', ['talk-1.mkv']]);

    // The same from a crumb, whose folder is a step of its own
    Object.assign(vm, {open_file: {name: 'notes.txt'}, dirty: true});
    said.length = 0;
    vm.go('/home');
    vm.discard('leave');
    await settled();
    assert.deepStrictEqual([vm.path, said], ['/home', [['path', '/home', false]]]);
});

// Files opened at `start` on the machine of FOLDERS: vm, what it told its host, the paths asked of
// the machine, the rows brought into view, and start_set, the host naming another place
async function files_open(t, start)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const fetch_before = globalThis.fetch;
    const asked = [];
    const rows = [];
    const said = [];
    globalThis.fetch = async function (address) {
        const where = new URL(address, 'http://page').searchParams.get('path');
        asked.push(where);
        if (Array.isArray(FOLDERS[where]) === false) {
            return {ok: false, status: 502, json: async () => ({error: `remote laptop: E…, scandir '${where}'`})};
        }
        const items = FOLDERS[where].map(v => ({name: v.replace(/\/$/, ''), kind: v.endsWith('/') ? 'dir' : 'file', size: 1, mtime_ms: 0}));
        return {ok: true, status: 200, json: async () => ({path: where, items})};
    };
    t.after(function () {
        globalThis.fetch = fetch_before;
    });
    const vm = {$nextTick: async v => ((v === undefined) ? undefined : v()), $refs: {}};
    vm.$emit = function (...args) {
        said.push(args);
    };
    vm.$el = {
        querySelector: function (selector) {
            return {
                scrollIntoView: function (options) {
                    rows.push(`${selector} in the ${(options.block === 'center') ? 'middle' : options.block}`);
                },
            };
        },
    };
    for (const [name, method] of Object.entries(file_manager.methods)) {
        vm[name] = method.bind(vm);
    }
    for (const [name, computed] of Object.entries(file_manager.computed)) {
        Object.defineProperty(vm, name, {get: () => computed.call(vm)});
    }
    Object.assign(vm, {base: '/b', start, offline: false, user: 'user'}, file_manager.data(), {top_show: function () {}});
    await vm.open_nearest(start);
    return {
        vm,
        said,
        asked,
        rows,
        start_set: async function (value) {
            vm.start = value;
            file_manager.watch.start.call(vm, value);
            await settled();
        },
    };
}

async function settled()
{
    for (let i = 0; i < 5; ++i) {
        await new Promise(v => setImmediate(v));
    }
}
