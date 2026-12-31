const assert = require('assert');
const component_drawn = require('./component_drawn');
const path = require('path');
const test = require('node:test');
const {h} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const APP = {name: 'shop', type: 'shell', app_folder: '/home/user/apps/shop', auth: 'authwall', remotes: ['vps1'], runs_in: 'machine'};
const SERVERS = [
    {name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1', title: 'vps1', phase: 'up', port: 41337, forwards: [], databases: [{name: 'shop', user: 'shop'}, {name: 'blog', user: 'blog'}]},
    {name: 'mongodb-1', engine: 'mongodb', version: '8.0', remote: 'vps1', title: 'vps1', phase: 'up', port: 41338, forwards: [], databases: [{name: 'events', user: 'events'}]},
    {name: 'couchdb-1', engine: 'couchdb', version: '3.5', remote: 'vps1', title: 'vps1', phase: 'up', port: 41339, forwards: [], databases: []},
    {name: 'couchdb-2', engine: 'couchdb', version: '3.5', remote: 'vps1', title: 'vps1', phase: 'stopped', port: 41340, forwards: [], databases: []},
];
const KEPT = {path: null, env: 'FILES_DIR'};
const ADDS = ['Database', 'New database…', 'Folder', 'Store for each user', 'REST'];

// A press on Folder wrote a folder into the app's config at once, with nothing to say no by
test('nothing an app is given is written before its Add, and Cancel and Esc leave all as it was', async function (t) {
    for (const [name, written] of [
        ['Database', {databases: [{server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}]}],
        ['Folder', {folders: [KEPT]}],
        ['Store for each user', {store: {server: 'couchdb-1'}}],
        ['REST', null],
    ]) {
        const tab = await tab_open(t, {});
        assert.deepStrictEqual([tab.tiles(), tab.rows().length], [ADDS, 0]);
        for (const by of ['Cancel', 'Esc']) {
            await tab.press(name);
            assert.deepStrictEqual([tab.tiles(), tab.rows().length, tab.open().find('select') === tab.focused()], [[], 1, true], `${name}: its row stands in place of the tiles`);
            if (by === 'Cancel') {
                await tab.press('Cancel');
            }
            else {
                await tab.key(tab.open().find('select'), 'Escape');
            }
            assert.deepStrictEqual([tab.tiles(), tab.rows().length], [ADDS, 0], `${name}: the tiles are back, by ${by}`);
        }
        assert.deepStrictEqual([tab.written, tab.stored, tab.emitted], [[], [], []], name);

        await tab.press(name);
        await tab.press('Add');
        assert.deepStrictEqual(tab.written, (written === null) ? [] : [Object.assign({name: 'shop', type: 'shell'}, written)], name);
        assert.deepStrictEqual(tab.stored.map(v => v.map(vv => [vv.kind, vv.env])), (written === null) ? [[['rest', 'REST_URL']]] : [], name);
        assert.deepStrictEqual([tab.is_open(), tab.rows().length, tab.has('Remove')], [false, 1, true], `${name}: a row as the others`);
    }
});

test('Add is off while the row could not be kept, and the row says why', async function (t) {
    const tab = await tab_open(t, {folders: [KEPT]});
    await tab.press('Folder');
    assert.deepStrictEqual(tab.says(), ['', 'muted', 'kept for it on its machine, made at its next start']);
    assert.strictEqual(tab.open().find('input').props.value, 'FILES_DIR_2', 'a name no other row fills');
    await tab.write('Which folder', 'machine');
    for (const [at, why] of [
        ['', 'type its full path, like /srv/photos'],
        ['srv/photos', 'a full path, like /srv/photos'],
        ['/etc/shop', 'a folder of the system\'s own: it gets a folder of its own, like /srv/photos'],
    ]) {
        await tab.write('The folder on its machine', at);
        assert.deepStrictEqual(tab.says(), [why, 'bad', why], at);
    }
    await tab.write('The folder on its machine', '/srv/photos.txt');
    assert.strictEqual(tab.says()[0], '', 'nobody has looked what is there');
    await tab.found({path: '/srv/photos.txt', is: 'file', why: ''});
    assert.deepStrictEqual(tab.says(), ['/srv/photos.txt is a file: pick a folder', 'bad', '/srv/photos.txt is a file: pick a folder']);
    await tab.write('The folder on its machine', '/srv/photos');
    await tab.found({path: '/srv/photos', is: 'none', why: ''});
    assert.deepStrictEqual(tab.says(), ['', 'muted', 'made at its next start when it is not there']);
    for (const [env, why] of [['', 'a variable needs a name'], ['files_dir', 'another row fills FILES_DIR already']]) {
        await tab.write('The variable it fills', env);
        assert.deepStrictEqual(tab.says(), [why, 'bad', why]);
        await tab.key(tab.field('The variable it fills'), 'Enter');
    }
    assert.deepStrictEqual([tab.written, tab.trouble()], [[], ''], 'nor does Enter add it');

    // Said in red, and kept all the same: a server that is not up may be up by the next start
    await tab.press('Cancel');
    await tab.press('Store for each user');
    await tab.write('Which CouchDB', 'couchdb-2');
    assert.deepStrictEqual(tab.says(), ['', 'bad', 'couchdb-2 is not up: see Databases']);
    await tab.press('Add');
    assert.deepStrictEqual(tab.written.map(v => v.store), [{server: 'couchdb-2'}]);
});

// Esc in a path's field closes the list of folders under it first, and the field tells of the next
// one itself; Enter closes the list too, and what is at the path is told a moment after the key
test('Esc and Enter in a path\'s field are the Cancel and the Add of its own row', async function (t) {
    const tab = await tab_open(t, {folders: [{path: '/srv/shop', env: 'FILES_DIR'}]});
    await tab.press('Folder');
    await tab.escape();
    assert.strictEqual(tab.is_open(), true, 'it was the Esc of a row that is there');
    await tab.write('Which folder', 'machine');
    await tab.escape();
    assert.strictEqual(tab.is_open(), false);

    await tab.press('Folder');
    await tab.write('Which folder', 'machine');
    await tab.write('The folder on its machine', '/srv/photos.txt');
    const pressed = tab.key(tab.field('The folder on its machine'), 'Enter');
    await tab.found({path: '/srv/photos.txt', is: 'file', why: ''});
    await pressed;
    assert.deepStrictEqual([tab.written, tab.says()[0]], [[], '/srv/photos.txt is a file: pick a folder']);
    await tab.write('The folder on its machine', '/srv/photos');
    await tab.key(tab.field('The folder on its machine'), 'Enter');
    assert.deepStrictEqual([tab.written.map(v => v.folders[1]), tab.is_open()], [[{path: '/srv/photos', env: 'FILES_DIR_2'}], false]);
});

test('a row serviceman refuses stays open as it was typed, and says why', async function (t) {
    const tab = await tab_open(t, {databases: [{server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}]});
    await tab.press('Folder');
    await tab.write('Which folder', 'machine');
    await tab.write('The folder on its machine', '/srv/photos');
    await tab.write('The variable it fills', '2x');
    tab.refuse('a variable\'s name (got "2X")');
    await tab.press('Add');
    assert.deepStrictEqual([tab.says(), tab.trouble()], [['', 'bad', 'Not kept: a variable\'s name (got "2X")'], '']);
    assert.deepStrictEqual(tab.open().find_all('input').map(v => v.props.value), ['/srv/photos', '2X']);
    assert.deepStrictEqual([tab.rows().length, tab.emitted], [2, []]);

    // What was refused is not said of what is typed after it, and is not written with another row
    await tab.write('The variable it fills', 'PHOTOS');
    assert.deepStrictEqual(tab.says(), ['', 'muted', 'made at its next start when it is not there']);
    tab.refuse('');
    await tab.write('Which database', 'mysql-1/blog');
    assert.deepStrictEqual(tab.written.pop(), {name: 'shop', type: 'shell', databases: [{server: 'mysql-1', database: 'blog', env: 'DATABASE_URL'}]});
    await tab.key(tab.field('The variable it fills'), 'Enter');
    assert.deepStrictEqual(tab.written.pop().folders, [{path: '/srv/photos', env: 'PHOTOS'}], 'Enter in its name is Add');
    assert.strictEqual(tab.is_open(), false);
});

test('one row is added at a time, and New database leads to its own page all the same', async function (t) {
    const tab = await tab_open(t, {folders: [KEPT]});
    const free = ADDS.map(v => [v, false]);
    assert.deepStrictEqual(tab.adds().map(v => [v.name, v.off]), free);
    await tab.press('REST');
    const why = 'One at a time: Add or Cancel the open row first';
    assert.deepStrictEqual(tab.adds(), [
        {name: 'Database', off: true, title: why},
        {name: 'New database…', off: false, title: 'made on vps1 and given to it'},
        {name: 'Folder', off: true, title: why},
        {name: 'Store for each user', off: true, title: why},
        {name: 'REST', off: true, title: why},
    ]);
    await tab.press('New database…');
    assert.deepStrictEqual(tab.emitted, [['new_database', {given: ['shop'], remote: 'vps1'}]]);
    await tab.press('Cancel');
    assert.deepStrictEqual(tab.adds().map(v => [v.name, v.off]), free);
    assert.deepStrictEqual([tab.written, tab.stored], [[], []]);
});

test('a row that is there is kept as it is changed, and goes at once, with one being added under it', async function (t) {
    const tab = await tab_open(t, {folders: [KEPT, {path: '/srv/photos', env: 'PHOTOS'}]});
    await tab.press('Database');
    await tab.write('Which database', 'mongodb-1/events', tab.open());
    assert.strictEqual(tab.open().find('input').props.value, 'MONGODB_URL', 'its name follows the server it is on');
    await tab.write('The variable it fills', 'own_dir', tab.rows()[0]);
    assert.deepStrictEqual(tab.written.pop(), {name: 'shop', type: 'shell', folders: [{path: null, env: 'OWN_DIR'}, {path: '/srv/photos', env: 'PHOTOS'}]});
    await tab.press('Remove');
    assert.deepStrictEqual(tab.written.pop().folders, [{path: '/srv/photos', env: 'PHOTOS'}]);
    await tab.press('Undo');
    assert.deepStrictEqual(tab.written.pop().folders.length, 2);
    assert.deepStrictEqual([tab.written, tab.rows().length, tab.is_open()], [[], 3, true]);
    await tab.press('Add');
    assert.deepStrictEqual(tab.written.map(v => v.databases), [[{server: 'mongodb-1', database: 'events', env: 'MONGODB_URL'}]]);

    // Kept in this browser, it is kept there at once too
    await tab.press('REST');
    await tab.press('Add');
    await tab.write('The variable it fills', 'DOCS_URL', tab.rows()[3]);
    assert.deepStrictEqual(tab.stored.map(v => v.map(vv => vv.env)), [['REST_URL'], ['DOCS_URL']]);
    assert.strictEqual(tab.written.length, 1);

    const picked = await tab_open(t, {folders: [{path: '/srv/photos', env: 'PHOTOS'}], store: {server: 'couchdb-1'}});
    await picked.write('Which CouchDB', 'couchdb-2');
    await picked.write('Which folder', 'kept');
    assert.deepStrictEqual(picked.written.map(v => [v.store.server, v.folders[0].path]), [['couchdb-2', '/srv/photos'], ['couchdb-2', null]]);
});

// An app has one store and one REST: with the one removed brought back, another could only be refused
test('Undo of a store or of REST takes the place of the one being added', async function (t) {
    for (const name of ['Store for each user', 'REST']) {
        const tab = await tab_open(t, {});
        await tab.press(name);
        await tab.press('Add');
        await tab.press('Remove');
        await tab.press(name);
        await tab.press('Undo');
        assert.deepStrictEqual([tab.is_open(), tab.rows().length], [false, 1], name);
        await tab.press('Remove');
        await tab.press('Folder');
        await tab.press('Undo');
        assert.deepStrictEqual([tab.is_open(), tab.rows().length], [true, 2], 'and no other');
    }
});

// The tab of the app given `given`, drawn by Vue into plain objects, and used as a person does: a
// press on a button by its words, a field by its label. Beside what stands on it, what serviceman
// and the browser were given to keep
async function tab_open(t, given)
{
    let refused = '';
    let entry = Object.assign({name: 'shop', type: 'shell'}, given);

    const written = [];
    const stored = [];
    const emitted = [];
    const folder_fields = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        if (address === '/api/v1/databases') {
            return new Response(JSON.stringify({servers: SERVERS}), {status: 200});
        }
        if (address === '/api/v1/config') {
            return new Response(JSON.stringify({text: JSON.stringify({services: [entry]})}), {status: 200});
        }
        assert.deepStrictEqual([options.method, address], ['PUT', '/api/v1/services/shop']);
        if (refused !== '') {
            return new Response(JSON.stringify({error: refused}), {status: 400});
        }
        entry = JSON.parse(options.body).service;
        written.push(entry);
        return new Response('{}', {status: 200});
    });
    globalThis.localStorage = {getItem: () => null, setItem: (name, text) => stored.push(JSON.parse(text))};
    t.after(() => delete globalThis.localStorage);

    const component = (await import(path.join(PUBLIC, 'app_data_tab.js'))).default;
    const folder_field = {
        inheritAttrs: false,
        props: ['modelValue'],
        emits: ['update:modelValue', 'found', 'escape'],
        created: function () {
            folder_fields.push(this);
        },
        render: function () {
            return h('input', {'aria-label': this.$attrs['aria-label'], value: this.modelValue, onInput: v => this.$emit('update:modelValue', v.target.value)});
        },
    };
    const page = component_drawn(Object.assign({}, component, {components: Object.assign({}, component.components, {'folder-field': folder_field})}), {
        app: Object.assign({}, APP, given),
        host: 'shop.localhost',
        onNew_database: v => emitted.push(['new_database', v]),
        onSaved: v => emitted.push(['saved', v]),
    });
    t.after(page.close);
    await settled();

    // The row being added, or null
    function open() {
        return page.root.find_class('app-data-item').find(v => v.text().includes('Cancel')) || null;
    }
    function button(name) {
        return page.root.find_all('button').find(v => (v.text() === name) || ((v.find('b') !== null) && (v.find('b').text() === name)));
    }

    // The field of that label in the row being added, or where that has none the first there is
    function field(label, row) {
        const [found] = [row || open() || page.root, page.root].flatMap(v => [v.find('select', label), v.find('input', label)]).filter(v => v !== null);
        return found;
    }
    async function write(label, value, row) {
        const node = field(label, row);
        node.value = value;
        page.event(node, 'input');
        page.event(node, 'change');
        await settled();
    }
    return {
        written,
        stored,
        emitted,
        open,
        field,
        write,
        refuse: function (why) {
            refused = why;
        },
        is_open: () => (open() !== null),
        focused: () => page.focused(),
        rows: () => page.root.find_class('app-data-item'),
        tiles: () => page.root.find_class('kind-tile').map(v => v.find('b').text()),
        adds: () => page.root.find_class('dt-head-act').map(v => ({name: v.text(), off: v.props.disabled, title: v.props.title})),
        has: v => (button(v) !== undefined),
        // [why Add is off, or '', the tone of what the row says, what it says]
        says: function () {
            const [add] = open().find_all('button').filter(v => v.text() === 'Add');
            const [line] = open().find_class('app-data-says');
            assert.strictEqual(add.props.disabled, (add.props.title !== ''));
            return [add.props.title, line.props.class.split(' ').pop(), line.text()];
        },
        // What is said over the rows
        trouble: () => page.root.find_class('app-data-line').filter(v => v.find_class('bad').length > 0).map(v => v.text()).join(' '),
        press: async function (name) {
            assert.strictEqual(button(name).props.disabled || false, false, `${name} is off`);
            page.event(button(name), 'click');
            await settled();
        },
        key: async function (node, key) {
            page.event(node, 'keydown', key);
            await settled();
        },
        // What the last path's field on the page tells of itself
        found: async function (what) {
            folder_fields.at(-1).$emit('found', what);
            await settled();
        },
        escape: async function () {
            folder_fields.at(-1).$emit('escape');
            await settled();
        },
    };
}

async function settled()
{
    for (let i = 0; i < 5; i++) {
        await new Promise(function (resolve) {
            setImmediate(resolve);
        });
    }
}
