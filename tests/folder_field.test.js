const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const FIELD = path.join(__dirname, '..', 'src', 'main', 'public', 'folder_field.js');

// What the disk of each machine holds, by where its Files answer: a folder is an object, one that
// may not be read null, a file its text; a machine not there answers nothing
const DISKS = {
    '/laptop/fs': {
        home: {user: {'.ssh': {}, 'media': {'photos': {winter: {}}, 'trip 2': {}, 'trip 10': {}}, 'music': {}, 'notes.txt': 'a line'}},
        root: null,
    },
    '/server/fs': {
        home: {user: {backups: {}}},
        srv: {photos: {}},
    },
};

test('the folders of a machine stand under the field, and one picked is gone into', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '/home/user/media', where: 'Laptop'});
    assert.strictEqual(vm.text, '/home/user/media/', 'what is in it is the next to be written');
    vm.list_open();
    assert.deepStrictEqual([vm.title, names(vm)], ['Folders in /home/user/media on Laptop', ['Up to /home/user', 'photos', 'trip 2', 'trip 10']], 'counted as they are counted in Files');
    await vm.take(row(vm, 'photos'));
    await settled();
    assert.deepStrictEqual([vm.text, names(vm), told(emitted, 'update:modelValue')], ['/home/user/media/photos/', ['Up to /home/user/media', 'winter'], ['/home/user/media/photos']]);
    await vm.take(row(vm, 'winter'));
    await settled();
    assert.deepStrictEqual([names(vm), vm.says], [['Up to /home/user/media/photos'], 'No folder in it.']);
    await vm.take(row(vm, 'Up to /home/user/media/photos'));
    assert.strictEqual(vm.text, '/home/user/media/photos/');
});

// A thing is moved most often to a folder beside its own, and the list had only those inside it: the
// other ones were a press on Up away, with nothing to say so
test('the folders beside the one given are offered until something is written', async function (t) {
    const {vm} = await field_open(t, {modelValue: '/home/user/media', beside: true});
    assert.deepStrictEqual(names(vm), ['Up to /home/user', 'photos', 'trip 2', 'trip 10', 'music'], 'after those in it, the one given and one with a dot before its name left out');
    write(vm, '/home/user/media/tr');
    await settled();
    assert.deepStrictEqual(names(vm), ['trip 2', 'trip 10']);

    const again = await field_open(t, {modelValue: '/home/user/media', beside: true});
    await again.vm.take(row(again.vm, 'music'));
    await settled();
    assert.deepStrictEqual([again.vm.text, again.vm.rows_beside], ['/home/user/music/', []], 'gone into, as any other');

    // Nothing is beside the top, nor beside one that is not there; a form that asks for none has none
    for (const [props, expected] of [[{modelValue: '/', beside: true}, []], [{modelValue: '/srv/photos', beside: true}, []], [{modelValue: '/home/user/media'}, []], [{modelValue: '/srv', base: '/server/fs', beside: true}, ['home']]]) {
        const other = await field_open(t, props);
        assert.deepStrictEqual(other.vm.rows_beside.map(v => v.name), expected, JSON.stringify(props));
    }
});

// Files shows the dot files by one choice for every list: the field offers the folders of a dot by it
test('where the dot files are shown, a folder with a dot before its name is offered too', async function (t) {
    const dot_files = (await import(path.join(path.dirname(FIELD), 'dot_files.js'))).default;
    t.after(() => (dot_files.shown = false));
    const {vm} = await field_open(t, {modelValue: '/home/user/media', beside: true});
    dot_files.shown = true;
    assert.deepStrictEqual(names(vm), ['Up to /home/user', 'photos', 'trip 2', 'trip 10', '.ssh', 'music']);
    write(vm, '/home/user/ss');
    await settled();
    assert.deepStrictEqual(names(vm), ['.ssh']);
});

test('a name begun is finished with Enter or Tab, and Enter on one written whole is the form\'s', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '/home/user'});
    write(vm, '/home/user/m');
    await settled();
    assert.deepStrictEqual([names(vm), vm.marked.name], [['media', 'music'], 'media'], 'the first it fits is marked');
    key(vm, 'ArrowDown');
    await settled();
    assert.strictEqual(vm.marked.name, 'music');
    assert.strictEqual(key(vm, 'Enter').prevented, true);
    await settled();
    assert.deepStrictEqual([vm.text, told(emitted, 'enter')], ['/home/user/music/', []]);

    write(vm, '/home/user/ME');
    await settled();
    key(vm, 'Tab');
    await settled();
    assert.strictEqual(vm.text, '/home/user/media/', 'as it is called there, however it was begun');

    write(vm, '/home/user/media');
    await settled();
    assert.strictEqual(vm.marked, null);
    key(vm, 'Enter');
    assert.deepStrictEqual([vm.open, told(emitted, 'enter').length], [false, 1]);
});

test('Enter waits while the folder of a name begun is read: what it fits is not known yet', async function (t) {
    const {vm, emitted, hold} = await field_open(t, {modelValue: '/home/user'});
    const answer = hold('/home/user/media');
    write(vm, '/home/user/media/ph');
    await settled();
    assert.deepStrictEqual([vm.reading, vm.says], [true, 'reading…']);
    key(vm, 'Enter');
    assert.deepStrictEqual([vm.open, told(emitted, 'enter')], [true, []]);
    answer();
    await settled();
    key(vm, 'Enter');
    await settled();
    assert.strictEqual(vm.text, '/home/user/media/photos/');
});

test('what is at the place is told once the list is closed', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '/home/user', none_says: 'the copy makes it'});
    for (const [text, is, why, says] of [
        ['/home/user/media', 'dir', '', ''],
        ['/home/user/new one/', 'none', '', 'It is not there: the copy makes it.'],
        ['/home/user/new one', 'none', '', 'No folder in it is called new one: the copy makes it.'],
        ['/home/user/notes.txt', 'file', '', 'notes.txt is a file, not a folder.'],
        ['/home/user/notes.txt/', 'file', '', 'That is a file, not a folder.'],
        ['/root', 'closed', 'permission denied', ''],
        ['/root/', 'closed', 'permission denied', 'It cannot be read: permission denied.'],
        ['~/media', 'dir', '', ''],
    ]) {
        const before = told(emitted, 'found').length;
        write(vm, text);
        await settled();
        assert.strictEqual(vm.says, says, text);
        assert.strictEqual(told(emitted, 'found').length, before, 'nothing while it is written');
        key(vm, 'Escape');
        await settled();
        assert.deepStrictEqual(told(emitted, 'found').at(-1), {path: text.replace(/\/$/, ''), is, why});
    }
    assert.deepStrictEqual(told(emitted, 'escape'), [], 'the first Escape closes the list');
    key(vm, 'Escape');
    assert.strictEqual(told(emitted, 'escape').length, 1, 'the next one is the form\'s');
});

test('from a folder that is not there the nearest one that is, and home, are a press away', async function (t) {
    const {vm} = await field_open(t, {modelValue: '/srv/photos/2026'});
    assert.deepStrictEqual(names(vm), ['Up to /', 'Home folder']);
    await vm.take(row(vm, 'Home folder'));
    await settled();
    assert.deepStrictEqual([vm.text, names(vm)], ['/home/user/', ['Up to /home', 'media', 'music']], 'by its path, one with a dot before its name left out');
    write(vm, '/home/user/.');
    await settled();
    assert.deepStrictEqual(names(vm), ['.ssh'], 'till a dot is written');
    write(vm, '/home/user/notes.txt/in/it/');
    await settled();
    assert.deepStrictEqual(names(vm), ['Up to /home/user', 'Home folder']);
    write(vm, '/root/');
    await settled();
    assert.deepStrictEqual(names(vm), ['Up to /', 'Home folder']);
});

test('another machine has folders of its own, and one that is away says so', async function (t) {
    const {vm, props, emitted, hold} = await field_open(t, {modelValue: '/srv/photos', where: 'Laptop'});
    assert.strictEqual(told(emitted, 'found').at(-1).is, 'none');
    const answer = hold('/srv');
    write(vm, '/srv/');
    await settled();
    Object.assign(props, {base: '/server/fs', where: 'Server'});
    await settled();
    assert.strictEqual(vm.reading, true);
    answer();
    await settled();
    assert.deepStrictEqual([vm.title, names(vm)], ['Folders in /srv on Server', ['Up to /', 'photos']]);
    Object.assign(props, {base: '/vps2/fs', where: 'VPS'});
    await settled();
    assert.deepStrictEqual([names(vm), vm.says], [[], 'It cannot be read: the machine is not connected.']);
    key(vm, 'Escape');
    await settled();
    assert.deepStrictEqual(told(emitted, 'found').at(-1), {path: '/srv', is: '', why: 'the machine is not connected'});
});

test('the first hundred of many folders stand in the list, and typing on narrows them', async function (t) {
    const many = Object.fromEntries(Array.from({length: 1200}, (v, i) => [`shoot ${i + 1}`, {}]));
    const {vm} = await field_open(t, {modelValue: '/many'}, {'/laptop/fs': {many}});
    assert.deepStrictEqual([names(vm).length, names(vm).slice(0, 3), vm.says], [101, ['Up to /', 'shoot 1', 'shoot 2'], 'the first 100 of 1,200: type on to narrow them']);
    write(vm, '/many/120');
    await settled();
    assert.deepStrictEqual([names(vm), vm.marked, vm.says], [['shoot 120', 'shoot 1120', 'shoot 1200'], null, ''], 'one that holds it further on is not what was begun');
});

test('places used lately are offered until something is written', async function (t) {
    const lately = [{key: 'server:/srv/photos', path: '/srv/photos', label: 'Server'}];
    const {vm, emitted} = await field_open(t, {modelValue: '/home/user/music', lately});
    vm.list_open();
    assert.deepStrictEqual(names(vm), ['/srv/photos', 'Up to /home/user']);
    key(vm, 'ArrowDown');
    await settled();
    key(vm, 'Enter');
    assert.deepStrictEqual([told(emitted, 'lately'), vm.open, told(emitted, 'enter')], [lately, false, []]);
    write(vm, '/home/user/music/');
    await settled();
    assert.deepStrictEqual(names(vm), ['Up to /home/user']);
});

test('in a form a row takes the folder as it is written so far, and closes the list', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '', use_row: true, none_says: 'it will be made'});
    vm.list_open();
    assert.deepStrictEqual(names(vm), ['Use /home/user', 'Up to /home', 'media', 'music'], 'home, while nothing is written');
    await vm.take(row(vm, 'media'));
    await settled();
    await vm.take(row(vm, 'Use /home/user/media'));
    await settled();
    assert.deepStrictEqual([vm.open, vm.text, told(emitted, 'found').at(-1).is], [false, '/home/user/media/', 'dir']);
    for (const [text, rows, says] of [
        ['/home/user/m', ['media', 'music', 'Use /home/user/m'], ''],
        ['/home/user/new', ['Use /home/user/new'], 'No folder in it is called new: it will be made.'],
        ['/home/user/new/', ['Use /home/user/new', 'Up to /home/user', 'Home folder'], 'It is not there: it will be made.'],
        ['/home/user/notes.txt', [], 'notes.txt is a file, not a folder.'],
        ['/home/user/..', [], 'No folder in it is called ..: it will be made.'],
        ['/root/', ['Up to /', 'Home folder'], 'It cannot be read: permission denied.'],
    ]) {
        write(vm, text);
        await settled();
        assert.deepStrictEqual([names(vm), vm.says], [rows, says], text);
    }
    write(vm, '/home/user/new');
    await settled();
    await vm.take(row(vm, 'Use /home/user/new'));
    await settled();
    assert.deepStrictEqual([vm.open, told(emitted, 'update:modelValue').at(-1), told(emitted, 'found').at(-1)], [false, '/home/user/new', {path: '/home/user/new', is: 'none', why: ''}]);
});

test('a form after an empty folder is not offered a full one, and hears that one is', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '/srv/photos', base: '/server/fs', use_row: true, empty: true});
    assert.deepStrictEqual(names(vm), ['Use /srv/photos', 'Up to /srv'], 'nothing is in it');
    write(vm, '/srv/');
    await settled();
    assert.deepStrictEqual([names(vm), vm.says], [['Up to /', 'photos'], 'It is not empty: write the name of a new folder after it.']);
    vm.list_close();
    await settled();
    assert.strictEqual(told(emitted, 'found').at(-1).is, 'not_empty');

    // Written by its name alone, it is read itself before anything is said of what is in it
    write(vm, '/home/user');
    vm.list_close();
    await settled();
    assert.deepStrictEqual(told(emitted, 'found').slice(-2).map(v => v.is), ['dir', 'not_empty']);

    // Come back to with Back, the field is made anew, and what it says of the folder stays; what
    // is in the folder a mount has now was put there by the mount
    const back = await field_open(t, {modelValue: '/home/user', base: '/server/fs', use_row: true, empty: true});
    assert.strictEqual(told(back.emitted, 'found').at(-1).is, 'not_empty');
    const own = await field_open(t, {modelValue: '/home/user', base: '/server/fs', use_row: true, empty: true, own: '/home/user'});
    assert.deepStrictEqual([told(own.emitted, 'found').at(-1).is, own.vm.rows[0].name, own.vm.says], ['dir', 'Use /home/user', '']);
});

test('a form that takes a path from / alone has one written from ~/ made one', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '', full: true});
    write(vm, '~');
    await settled();
    assert.strictEqual(vm.text, '~', 'more may follow');
    write(vm, '~/me');
    await settled();
    assert.deepStrictEqual([vm.text, names(vm), told(emitted, 'update:modelValue').at(-1)], ['/home/user/me', ['media'], '/home/user/me']);

    // Pasted before the machine said where home is
    const slow = await field_open(t, {modelValue: '/home/user/music', full: true});
    const answer = slow.hold('');
    write(slow.vm, '~/media/ph');
    await settled();
    assert.strictEqual(slow.vm.text, '~/media/ph');
    answer();
    await settled();
    assert.deepStrictEqual([slow.vm.text, names(slow.vm), told(slow.emitted, 'update:modelValue').at(-1)], ['/home/user/media/ph', ['photos'], '/home/user/media/ph']);

    // One the form came with is not touched, and on a machine that is away none is
    const given = await field_open(t, {modelValue: '~/media', full: true});
    assert.deepStrictEqual([given.vm.text, told(given.emitted, 'update:modelValue')], ['~/media/', []]);
    const away = await field_open(t, {modelValue: '', full: true, base: '/vps2/fs'});
    write(away.vm, '~/media');
    await settled();
    assert.strictEqual(away.vm.text, '~/media');
});

test('a form that is after files says which, and may write a pattern of their names', async function (t) {
    const {vm, emitted} = await field_open(t, {modelValue: '~/*.txt', files_say, use_row: true});
    assert.deepStrictEqual([vm.text, vm.says, told(emitted, 'found').at(-1)], ['~/*.txt', '*.txt of notes.txt', {path: '~/*.txt', is: 'dir', why: ''}], 'a pattern is no folder to be gone into');
    vm.list_open();
    assert.deepStrictEqual(names(vm), ['Use /home/user/*.txt']);
    await vm.take(vm.rows[0]);
    await settled();
    assert.deepStrictEqual([vm.open, vm.text], [false, '/home/user/*.txt']);
    write(vm, '/home/user/');
    await settled();
    assert.strictEqual(vm.says, 'all of notes.txt');
    write(vm, '/home/user/mu');
    await settled();
    assert.deepStrictEqual([names(vm), vm.says], [['music', 'Use /home/user/mu'], ''], 'a name begun is a folder\'s');
    write(vm, '/nowhere/*.txt');
    vm.list_close();
    await settled();
    assert.strictEqual(told(emitted, 'found').at(-1).is, 'none', 'it is the folder that is not there');
});

function files_say(files, part)
{
    return `${part || 'all'} of ${files.join(', ')}`;
}

test('while no machine is picked the field is an input alone', async function (t) {
    const {vm, props, emitted} = await field_open(t, {modelValue: '', base: '', use_row: true});
    vm.focus();
    write(vm, '/srv/photos');
    await settled();
    assert.deepStrictEqual([vm.open, told(emitted, 'update:modelValue'), told(emitted, 'found').at(-1).is], [false, ['/srv/photos'], '']);
    props.base = '/server/fs';
    await settled();
    assert.strictEqual(told(emitted, 'found').at(-1).is, 'dir');
});

test('the input carries what the form gives it, and says it has a list', async function () {
    const folder_field = (await import(FIELD)).default;
    const html = await renderToString(createSSRApp(folder_field, {modelValue: '/srv', base: '/laptop/fs', id: 'mount-to', placeholder: 'the folder there'}));
    const [input] = /<input[^>]*>/.exec(html);
    for (const v of ['id="mount-to"', 'placeholder="the folder there"', 'value="/srv/"', 'role="combobox"', 'aria-expanded="false"']) {
        assert.ok(input.includes(v), `${v} in ${input}`);
    }
});

// The field alive, its input and the window standing in: {vm, props, emitted, hold}, hold(path)
// keeping the answers for a path back until what it gives is called
async function field_open(t, props, disks = DISKS)
{
    const folder_field = (await import(FIELD)).default;
    const held = new Map();
    function hold(path) {
        let answer = null;
        held.set(path, new Promise(function (resolve) {
            answer = resolve;
        }));
        return answer;
    }
    t.mock.method(globalThis, 'fetch', async function (address) {
        const at = new URL(address, 'http://serviceman.localhost');
        const wanted = at.searchParams.get('path');
        await held.get(wanted);
        return disk_answer(disks[at.pathname], wanted, at.pathname);
    });

    // The field goes before the window it listens to
    let field = null;
    t.after(() => field.close());
    const nothing = {addEventListener: ignore, removeEventListener: ignore};
    for (const [name, value] of [['document', Object.assign({getElementById: () => null}, nothing)], ['window', Object.assign({visualViewport: nothing}, nothing)]]) {
        const before = Object.getOwnPropertyDescriptor(globalThis, name);
        Object.defineProperty(globalThis, name, {configurable: true, value});
        t.after(function () {
            delete globalThis[name];
            if (before !== undefined) {
                Object.defineProperty(globalThis, name, before);
            }
        });
    }
    field = component_live(folder_field, Object.assign({base: '/laptop/fs'}, props));
    const input = new EventTarget();
    field.vm.$.refs = {input: Object.assign(input, {focus: ignore, setSelectionRange: ignore})};
    await settled();
    return Object.assign(field, {hold});
}

// What a machine answers for a folder, in the words its agent and serviceman say it in
function disk_answer(disk, wanted, base)
{
    if (disk === undefined) {
        return answer_of(409, {error: `${base.split('/')[1]} is not connected`});
    }
    const full = wanted.replace(/^(?:~|$)/, '/home/user');
    let found = disk;
    for (const name of full.split('/').filter(v => v !== '')) {
        if (typeof found === 'string') {
            return answer_of(502, {error: `remote laptop: ENOTDIR: not a directory, scandir '${full}'`});
        }
        if ((found === null) || (found[name] === undefined)) {
            return answer_of(502, {error: `remote laptop: ENOENT: no such file or directory, scandir '${full}'`});
        }
        found = found[name];
    }
    if (typeof found === 'string') {
        return answer_of(502, {error: `remote laptop: ENOTDIR: not a directory, scandir '${full}'`});
    }
    if (found === null) {
        return answer_of(502, {error: `remote laptop: EACCES: permission denied, scandir '${full}'`});
    }
    return answer_of(200, {path: full, items: Object.keys(found).map(v => ({name: v, kind: (typeof found[v] === 'string') ? 'file' : 'dir'}))});
}

function answer_of(status, value)
{
    return {ok: status === 200, status, json: async () => value};
}

function names(vm)
{
    return vm.rows.map(v => v.name);
}

function row(vm, name)
{
    return vm.rows.find(v => v.name === name);
}

function told(emitted, name)
{
    return emitted.filter(v => v[0] === name).map(v => v[1]);
}

function write(vm, text)
{
    vm.typed({target: {value: text}});
}

// A key pressed in the field, and whether the field took it: {prevented}
function key(vm, name)
{
    const out = {prevented: false};
    vm.key_input({
        key: name,
        isComposing: false,
        preventDefault: function () {
            out.prevented = true;
        },
        stopPropagation: ignore,
    });
    return out;
}

function ignore()
{
}

async function settled()
{
    for (let i = 0; i < 20; ++i) {
        await new Promise(v => setImmediate(v));
    }
}
