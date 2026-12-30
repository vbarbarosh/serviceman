const assert = require('assert');
const path = require('path');
const test = require('node:test');
const {createRenderer, h, nextTick, reactive} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const DOTS = '•'.repeat(8);
const NOTES = {name: 'notes', type: 'shell', remotes: ['vps1'], runs_in: 'machine', auth: null};
const KEPT = {key: 'kept:APP_TOKEN', kind: 'kept', name: 'APP_TOKEN', length: 40};

// The boxes and buttons by what they are called
const NAME = 'The name of the variable';
const VALUE = 'Its value';
const FILLS = 'The variable it fills';
const FOLDER = 'The folder on its machine';
const WHICH = 'Which database';

// What vue asks of a browser to draw with, over plain objects
const NODE_OPERATIONS = {
    createComment: () => node_make('', ''),
    createElement: v => node_make(v, ''),
    createText: v => node_make('', v),
    insert: function (node, parent, before) {
        node_remove(node);
        parent.nodes.splice(before ? parent.nodes.indexOf(before) : parent.nodes.length, 0, node);
        node.parentNode = parent;
    },
    nextSibling: v => (v.parentNode.nodes[v.parentNode.nodes.indexOf(v) + 1] || null),
    parentNode: v => v.parentNode,
    patchProp: function (node, key, _, value) {
        node.props[key] = value;
        if ((key === 'checked') || (key === 'value')) {
            node[key] = value;
        }
    },
    remove: node_remove,
    setElementText: function (node, text) {
        node.nodes = [node_make('', text)];
    },
    setText: function (node, text) {
        node.text = text;
    },
};

// What vue looks for in a browser when it writes a value into a box
globalThis.Document = class {};
globalThis.ShadowRoot = class {};

// The box the keys were last sent to
let keys_at = null;

test('a name and a value typed, then Add: one variable is asked for', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'MODE');
    await form.type(VALUE, 'production');
    assert.deepStrictEqual(form.told('save'), [], 'nothing before the button');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save'), [{kind: 'env', was: null, rows: [{name: 'MODE', value: 'production', secret: false}]}]);
});

// Its = was taken out of the box while the keys stayed there, and the value ran on into the name
test('NAME=value typed in the name\'s box goes on in the value\'s', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'MODE=');
    assert.strictEqual(form.keys_at(), form.boxes(VALUE)[0]);
    await form.type(VALUE, 'a=b');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save')[0].rows, [{name: 'MODE', value: 'a=b', secret: false}]);
});

test('a few at once are asked together, each by its own name', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'MODE');
    await form.press('+ another');
    await form.type(NAME, 'MODE', 1);
    assert.ok(form.text().includes('MODE is here twice.'));
    await form.press('Add 2');
    assert.deepStrictEqual(form.told('save'), []);
    await form.type(NAME, 'LOCALE', 1);
    await form.type(VALUE, 'en', 1);
    await form.press('Add 2');
    assert.deepStrictEqual(form.told('save').map(v => v.rows), [[{name: 'MODE', value: '', secret: false}, {name: 'LOCALE', value: 'en', secret: false}]]);
});

// Red words over a form nobody has touched yet would blame a person for opening it
test('that a name is empty is said once the button was pressed, not before', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    assert.strictEqual(form.text().includes('needs a name'), false);
    await form.press('Add');
    assert.ok(form.text().includes('A variable needs a name.'));
    assert.deepStrictEqual(form.told('save'), []);
    await form.type(NAME, 'MODE');
    assert.strictEqual(form.text().includes('needs a name'), false, 'and no more once it has one');
});

test('a name that is taken, and one no variable may have, are said as they are typed', async function (t) {
    const cases = [
        ['LOCALE', 'LOCALE is there already: its pencil changes it.'],
        ['2ND', '2ND is no name for a variable: letters, digits and _, and no digit first.'],
        ['APP-URL', 'APP-URL is no name for a variable: letters, digits and _, and no digit first.'],
    ];
    for (const [name, said] of cases) {
        const form = await form_open(t, {kind: 'env', taken: ['LOCALE']});
        await form.type(NAME, name);
        assert.ok(form.text().includes(said), form.text());
        await form.press('Add');
        assert.deepStrictEqual(form.told('save'), [], name);
    }
});

test('a name that looks like a secret ticks the box, until the person has ticked it their own way', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'MODE');
    assert.strictEqual(form.tick().checked, false);
    await form.type(NAME, 'APP_TOKEN');
    assert.strictEqual(form.tick().checked, true);
    assert.ok(form.text().includes('A secret is kept out of serviceman.json, and no page shows it again.'));
    await form.set_tick(false);
    await form.type(NAME, 'OTHER_TOKEN');
    await form.type(VALUE, 'postgres://shop:hunter2@db.example.com/shop');
    assert.strictEqual(form.tick().checked, false, 'it is theirs now');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save')[0].rows, [{name: 'OTHER_TOKEN', value: 'postgres://shop:hunter2@db.example.com/shop', secret: false}]);
});

test('a URL with a password in it ticks the box whatever its name is', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'BACKEND');
    await form.type(VALUE, 'postgres://shop:hunter2@db.example.com/shop');
    assert.strictEqual(form.tick().checked, true);
    await form.type(VALUE, 'postgres://shop@db.example.com/shop');
    assert.strictEqual(form.tick().checked, false);
});

test('a secret with no value is not asked for, and an empty plain variable is', async function (t) {
    const secret = await form_open(t, {kind: 'env'});
    await secret.type(NAME, 'APP_TOKEN');
    await secret.press('Add');
    assert.ok(secret.text().includes('APP_TOKEN needs a value.'));
    assert.deepStrictEqual(secret.told('save'), []);
    const plain = await form_open(t, {kind: 'env'});
    await plain.type(NAME, 'MODE');
    await plain.press('Add');
    assert.deepStrictEqual(plain.told('save')[0].rows, [{name: 'MODE', value: '', secret: false}]);
});

// serviceman keeps variables for a program alone: an image's go into its entry, all of them
test('a variable of an image has no box to tick and is never asked for as a secret', async function (t) {
    const form = await form_open(t, {kind: 'env', keeps: false});
    await form.type(NAME, 'APP_TOKEN');
    await form.type(VALUE, 'hunter2');
    assert.strictEqual(form.tick(), undefined);
    assert.strictEqual(form.text().includes('a secret it reads by name'), false);
    assert.ok(form.text().includes('Its row shows dots in place of it; serviceman.json has it as it is typed.'), 'where it is kept is said');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save')[0].rows, [{name: 'APP_TOKEN', value: 'hunter2', secret: false}]);
});

test('lines of an env file pasted are a row each, and each can be left out', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    assert.strictEqual(await form.paste(NAME, '# the shop\nMODE=production\nexport APP_TOKEN="hunter2"\n\nLOCALE=en\n'), true);
    assert.deepStrictEqual(form.boxes(NAME).map(v => v.value), ['MODE', 'APP_TOKEN', 'LOCALE']);
    await form.press('Leave this one out', 2);
    await form.press('Add 2');
    assert.deepStrictEqual(form.told('save')[0].rows, [{name: 'MODE', value: 'production', secret: false}, {name: 'APP_TOKEN', value: 'hunter2', secret: true}]);
});

test('three lines pasted make the button say Add 3', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.paste(NAME, 'A=1\nB=2\nC=3');
    await form.press('Add 3');
    assert.strictEqual(form.told('save')[0].rows.length, 3);
});

// A value may hold an = of its own, and the row typed so far is not thrown away for the pasted
test('one line pasted as a value stays a value, and more lines go under the row typed so far', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'QUERY');
    assert.strictEqual(await form.paste(VALUE, 'a=1&b=2'), false, 'the browser puts it in');
    assert.strictEqual(await form.paste(VALUE, 'MODE=production\nLOCALE=en'), true);
    assert.deepStrictEqual(form.boxes(NAME).map(v => v.value), ['QUERY', 'MODE', 'LOCALE']);
});

test('a variable kept for it has its name fixed and says its length, never its value', async function (t) {
    const form = await form_open(t, {kind: 'env', was: KEPT});
    const [name] = form.boxes(NAME);
    const [value] = form.boxes(VALUE);
    assert.deepStrictEqual([name.value, name.props.readonly], ['APP_TOKEN', true]);
    assert.deepStrictEqual([value.value, value.props.placeholder], ['', '40 characters kept: type the new value']);
    assert.deepStrictEqual([form.tick().checked, form.tick().props.disabled], [true, true], 'and it stays a secret');
    await form.press('Save');
    assert.ok(form.text().includes('APP_TOKEN needs a value.'));
    await form.type(VALUE, 'hunter3');
    await form.press('Save');
    assert.deepStrictEqual(form.told('save'), [{kind: 'env', was: KEPT, rows: [{name: 'APP_TOKEN', value: 'hunter3', secret: true}]}]);
});

test('a plain variable opens with its value, and its box makes it a secret', async function (t) {
    const was = {key: 'env:MODE', kind: 'env', name: 'MODE', value: 'production'};
    const form = await form_open(t, {kind: 'env', was});
    assert.deepStrictEqual([form.boxes(NAME)[0].value, form.boxes(VALUE)[0].value, form.tick().checked], ['MODE', 'production', false]);
    assert.strictEqual(form.text().includes('+ another'), false, 'it is this one alone');
    await form.set_tick(true);
    await form.press('Save');
    assert.deepStrictEqual(form.told('save'), [{kind: 'env', was, rows: [{name: 'MODE', value: 'production', secret: true}]}]);
});

test('a folder is kept for it unless one of its machine is asked', async function (t) {
    const kept = await form_open(t, {kind: 'folder'});
    assert.ok(kept.text().includes('kept for it on vps1'));
    assert.ok(kept.text().includes('~/serviceman-agent/data/notes/files'));
    await kept.press('Add');
    assert.deepStrictEqual(kept.told('save'), [{kind: 'folder', was: null, folder: {path: null, env: 'FILES_DIR'}}]);

    const there = await form_open(t, {kind: 'folder', taken: ['FILES_DIR'], index: 1});
    await there.set_radio('there');
    await there.press('Add');
    assert.ok(there.text().includes('A folder needs its full path, like /srv/photos.'));
    await there.type(FOLDER, '/srv/photos');
    await there.type(FILLS, 'photos-dir');
    assert.strictEqual(there.boxes(FILLS)[0].value, 'PHOTOSDIR', 'as an env takes it');
    await there.press('Add');
    assert.deepStrictEqual(there.told('save'), [{kind: 'folder', was: null, folder: {path: '/srv/photos', env: 'PHOTOSDIR'}}]);
});

test('a second folder has a name and a place of its own', async function (t) {
    const form = await form_open(t, {kind: 'folder', taken: ['FILES_DIR'], index: 1, app: Object.assign({}, NOTES, {runs_in: 'container'})});
    assert.strictEqual(form.boxes(FILLS)[0].value, 'FILES_DIR_2');
    assert.ok(form.text().includes('/data/files-2'), 'as its container has it');
    await form.type(FILLS, 'FILES_DIR');
    assert.ok(form.text().includes('FILES_DIR is filled by another row.'));
    await form.press('Add');
    await form.type(FILLS, '');
    assert.ok(form.text().includes('It fills a variable: that one needs a name.'));
    await form.press('Add');
    assert.deepStrictEqual(form.told('save'), []);
});

// The config refuses each of them: said here, nothing is sent to be refused
test('a folder of the system, and one that is no full path, are not asked for', async function (t) {
    const cases = [
        ['photos', 'A folder needs its full path'],
        ['/srv/../etc', 'A folder needs its full path'],
        ['/srv//photos', 'A folder needs its full path'],
        ['/', 'A folder needs its full path'],
        ['/etc', 'That is a folder of the system\'s own'],
        ['/usr/share/notes', 'That is a folder of the system\'s own'],
        ['/var/lib/serviceman', 'That is a folder of the system\'s own'],
    ];
    for (const [folder, said] of cases) {
        const form = await form_open(t, {kind: 'folder'});
        await form.set_radio('there');
        await form.type(FOLDER, folder);
        assert.ok(form.text().includes(said), `${folder}: ${form.text()}`);
        await form.press('Add');
        assert.deepStrictEqual(form.told('save'), [], folder);
    }
    const form = await form_open(t, {kind: 'folder'});
    await form.set_radio('there');
    await form.type(FOLDER, '/etcetera');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save').map(v => v.folder.path), ['/etcetera'], 'a name that only begins like one is no folder of the system');
});

test('the first database that is free is picked by itself, and that is no change of the person', async function (t) {
    const servers = [
        server_make('mysql-1', 'mysql', {phase: 'stopped'}),
        server_make('postgresql-1', 'postgresql', {databases: [{name: 'notes', user: 'notes'}, {name: 'theirs', user: null}, {name: 'shop', user: 'shop'}]}),
    ];

    // The databases are read while the form stands open
    const form = await form_open(t, {kind: 'database', groups: null, none: 'reading the databases…', taken: ['DATABASE_URL', 'database:postgresql-1/notes']});
    assert.ok(form.text().includes('reading the databases…'));
    form.props.groups = await groups_of(servers);
    await nextTick();
    assert.strictEqual(form.select(WHICH).value, 'postgresql-1/shop');
    assert.strictEqual(form.boxes(FILLS)[0].value, 'DATABASE_URL_2');
    assert.ok(form.text().includes(`postgresql://shop:${DOTS}@127.0.0.1:41000/shop`));
    assert.strictEqual(form.told('changed').includes(true), false);
    await form.press('Add');
    assert.deepStrictEqual(form.told('save'), [{kind: 'database', was: null, pick: {server: 'postgresql-1', database: 'shop', env: 'DATABASE_URL_2'}}]);
});

test('the variable of a database follows the kind of the one picked, until it is typed over', async function (t) {
    const servers = [server_make('postgresql-1', 'postgresql'), server_make('mongodb-1', 'mongodb'), server_make('couchdb-1', 'couchdb')];
    const form = await form_open(t, {kind: 'database', groups: await groups_of(servers)});
    const names = [form.boxes(FILLS)[0].value];
    for (const key of ['mongodb-1/shop', 'couchdb-1/shop', 'postgresql-1/shop']) {
        await form.pick(WHICH, key);
        names.push(form.boxes(FILLS)[0].value);
    }
    assert.deepStrictEqual(names, ['DATABASE_URL', 'MONGODB_URL', 'COUCHDB_URL', 'DATABASE_URL']);
    await form.pick(WHICH, 'couchdb-1/shop');
    assert.ok(form.text().includes('As its admin, with COUCHDB_SECRET, the secret it trusts a signed user name by.'));
    await form.type(FILLS, 'EVENTS_URL');
    await form.pick(WHICH, 'mongodb-1/shop');
    assert.strictEqual(form.boxes(FILLS)[0].value, 'EVENTS_URL');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save')[0].pick, {server: 'mongodb-1', database: 'shop', env: 'EVENTS_URL'});
});

test('with no database to pick the form says why and offers to make one', async function (t) {
    const none = 'No database on vps1, or brought to it, to pick.';
    const form = await form_open(t, {kind: 'database', groups: await groups_of([server_make('mysql-1', 'mysql', {phase: 'stopped'})]), none});
    assert.ok(form.text().includes(none));
    assert.deepStrictEqual(form.buttons(), ['Make a new one…', 'Cancel'], 'there is nothing to add');
    await form.press('Make a new one…');
    assert.strictEqual(form.told('new_database').length, 1);
    assert.deepStrictEqual(form.told('save'), []);
});

// It opened with none picked, and Add asked for a database with no name
test('with every database it reaches given to it already there is nothing to add but a new one', async function (t) {
    const form = await form_open(t, {kind: 'database', groups: await groups_of([server_make('postgresql-1', 'postgresql')]), none: 'It has every database it reaches already.', taken: ['DATABASE_URL', 'database:postgresql-1/shop']});
    assert.ok(form.text().includes('It has every database it reaches already.'));
    assert.deepStrictEqual(form.buttons(), ['Make a new one…', 'Cancel']);
});

test('a database it has that is gone is still said, and another takes its place', async function (t) {
    const was = {key: 'database:0', kind: 'database', name: 'DATABASE_URL', server: 'postgresql-1', database: 'gone'};
    const form = await form_open(t, {kind: 'database', was, groups: await groups_of([server_make('postgresql-1', 'postgresql')])});
    assert.strictEqual(form.select(WHICH).value, 'postgresql-1/gone');
    assert.ok(form.text().includes('postgresql-1/gone, not there now'));
    await form.pick(WHICH, 'postgresql-1/shop');
    await form.press('Save');
    assert.deepStrictEqual(form.told('save'), [{kind: 'database', was, pick: {server: 'postgresql-1', database: 'shop', env: 'DATABASE_URL'}}]);
});

test('a store for each user is a CouchDB picked, and fills no variable', async function (t) {
    const couches = [server_make('couchdb-1', 'couchdb'), server_make('couchdb-2', 'couchdb')];
    const form = await form_open(t, {kind: 'database', groups: [], couches, app: Object.assign({}, NOTES, {auth: 'authwall'})});
    assert.strictEqual(form.select(WHICH).value, 'store:couchdb-1');
    assert.ok(form.text().includes('at its own address, for whoever authwall signs in'));
    assert.deepStrictEqual(form.boxes(FILLS), []);
    await form.pick(WHICH, 'store:couchdb-2');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save'), [{kind: 'store', was: null, store: {server: 'couchdb-2'}}]);
});

test('a secret read by name is asked with its value, or copied from the library', async function (t) {
    const form = await form_open(t, {kind: 'secret', library: ['smtp'], taken: ['secret:credentials']});
    await form.type('The name of the secret', 'credentials');
    assert.ok(form.text().includes('credentials is there already: its pencil changes it.'));
    await form.type('The name of the secret', 'mail');
    assert.ok(form.text().includes('secrets mail'), 'and how the program reads it');
    await form.press('Add');
    assert.ok(form.text().includes('A secret needs a value: type one, or copy one from the library.'));
    await form.pick('Copy its value from the library', 'smtp');
    await form.press('Add');
    assert.deepStrictEqual(form.told('save'), [{kind: 'secret', was: null, name: 'mail', value: '', copy_from: 'smtp'}]);

    // One or the other: what was given last is seen to take the place of what was before
    await form.type(VALUE, 'hunter2');
    assert.strictEqual(form.select('Copy its value from the library').value, '');
    await form.pick('Copy its value from the library', 'smtp');
    assert.strictEqual(form.boxes(VALUE)[0].value, '');
});

// Taken away in one press, a person has to know first what of it they lose
test('before one is taken away it is said what goes with it and what stays', async function (t) {
    const cases = [
        [{kind: 'env', name: 'MODE', value: 'production'}, 'Take MODE away?'],
        [KEPT, 'Take APP_TOKEN away? Its value goes with it.'],
        [{kind: 'database', name: 'DATABASE_URL', server: 'postgresql-1', database: 'shop'}, 'Take DATABASE_URL away? The database itself stays, on postgresql-1.'],
        [{kind: 'folder', name: 'FILES_DIR', path: null, index: 0}, 'Take FILES_DIR away? What is in it stays on vps1.'],
        [{kind: 'folder', name: 'PHOTOS_DIR', path: '/srv/photos', index: 1}, 'Take PHOTOS_DIR away? /srv/photos itself stays on vps1.'],
        [{kind: 'store', name: '/_couch', server: 'couchdb-1'}, 'Take /_couch away? What each user has there stays on couchdb-1.'],
        [{kind: 'secret', name: 'credentials', length: 12}, 'Take credentials away? The program finds it no more.'],
    ];
    for (const [was, said] of cases) {
        const form = await form_open(t, {kind: 'drop', was, when: 'notes restarts'});
        assert.strictEqual(form.text(), `${said} notes restarts Cancel Take away`);
        await form.press('Take away');
        assert.deepStrictEqual(form.told('save'), [{kind: 'drop', was}]);
    }
});

test('Cancel tells that it was pressed and nothing else', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.press('Cancel');
    assert.deepStrictEqual(form.emitted, [['cancel']]);
});

test('Esc is Cancel only while nothing typed would be lost', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'MODE');
    await form.press_key('Escape');
    assert.deepStrictEqual(form.told('cancel').length, 0);
    await form.type(NAME, '');
    await form.press_key('Escape');
    assert.deepStrictEqual(form.told('cancel').length, 1);

    // One that is being taken away: a refusal is still to be said here
    const drop = await form_open(t, {kind: 'drop', was: KEPT, busy: true});
    await drop.press_key('Escape');
    assert.deepStrictEqual(drop.told('cancel').length, 0);
});

// The rest of the page greys its pencils by it, and gives them back
test('that something is typed is told, and that it was put back', async function (t) {
    const env = await form_open(t, {kind: 'env', was: {key: 'env:MODE', kind: 'env', name: 'MODE', value: 'production'}});
    await env.type(VALUE, 'test');
    assert.strictEqual(env.told('changed').at(-1), true);
    await env.type(VALUE, 'production');
    assert.strictEqual(env.told('changed').at(-1), false);

    const folder = await form_open(t, {kind: 'folder'});
    await folder.set_radio('there');
    assert.strictEqual(folder.told('changed').at(-1), true);
    await folder.set_radio('kept');
    assert.strictEqual(folder.told('changed').at(-1), false);

    const groups = await groups_of([server_make('postgresql-1', 'postgresql'), server_make('mongodb-1', 'mongodb')]);
    const database = await form_open(t, {kind: 'database', groups});
    await database.pick(WHICH, 'mongodb-1/shop');
    assert.strictEqual(database.told('changed').at(-1), true);
    await database.pick(WHICH, 'postgresql-1/shop');
    assert.strictEqual(database.told('changed').at(-1), false);
});

test('while its answer is on its way nothing is asked again, and why it was refused is said', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.type(NAME, 'MODE');
    form.props.busy = true;
    await nextTick();
    assert.deepStrictEqual(form.greyed(), ['Cancel', 'Add']);
    await form.press_enter();
    assert.deepStrictEqual(form.told('save'), []);
    Object.assign(form.props, {busy: false, trouble: 'notes is busy taking its new version: try again when it is done'});
    await nextTick();
    assert.ok(form.text().includes('notes is busy taking its new version: try again when it is done'));
    assert.deepStrictEqual([form.boxes(NAME)[0].value, form.greyed()], ['MODE', []], 'what was typed is still there');
});

test('a program is offered a secret it reads by name in a variable\'s place', async function (t) {
    const form = await form_open(t, {kind: 'env'});
    await form.press('or a secret it reads by name');
    assert.deepStrictEqual(form.emitted, [['kind', 'secret']]);
});

async function public_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

function server_make(name, engine, more)
{
    return Object.assign({name, engine, version: '17', remote: 'vps1', title: 'vps1', phase: 'up', port: 41000, forwards: [], databases: [{name: 'shop', user: 'shop'}]}, more);
}

async function groups_of(servers)
{
    const app_databases = await public_of('app_databases');
    return app_databases(servers, NOTES);
}

// The form open as vue draws it, its boxes typed into and its buttons pressed as a browser would
// tell of it; the keys going to its first box as it opens is a browser's alone and left out
//
//     given    what its card gives it, a new row of a program on vps1 where nothing is said
async function form_open(t, given)
{
    const variable_form = await public_of('variable_form');
    const emitted = [];
    const props = reactive(Object.assign({was: null, app: NOTES, taken: [], keeps: true}, given));
    const listeners = {};
    for (const name of variable_form.emits) {
        listeners[`on${name[0].toUpperCase()}${name.slice(1)}`] = function (...args) {
            emitted.push([name, ...args]);
        };
    }
    const page = node_make('body', '');
    const drawn = Object.assign({}, variable_form, {mounted: undefined});
    const app = createRenderer(NODE_OPERATIONS).createApp({render: () => h(drawn, Object.assign({}, props, listeners))});
    app.mount(page);
    t.after(() => app.unmount());

    function named(tag, name) {
        return nodes_under(page).filter(v => (v.tag === tag) && ((v.props['aria-label'] === name) || (text_of(v) === name)));
    }
    async function tell(node, name, more) {
        let is_prevented = false;

        const event = Object.assign({target: node, preventDefault: function () {
            is_prevented = true;
        }}, more);
        const own = node.props[`on${name[0].toUpperCase()}${name.slice(1)}`];
        for (const handler of [...(node.heard[name] || []), own].flat().filter(v => (v !== undefined))) {
            handler(event);
        }
        await nextTick();
        return is_prevented;
    }
    const [form] = nodes_under(page).filter(v => (v.tag === 'form'));
    return {
        emitted,
        props,
        told: v => emitted.filter(vv => (vv[0] === v)).map(vv => vv[1]),
        text: () => text_of(form),
        keys_at: () => keys_at,
        boxes: v => named('input', v),
        select: v => named('select', v)[0],
        buttons: () => nodes_under(form).filter(v => (v.tag === 'button')).map(v => text_of(v) || v.props['aria-label']),
        greyed: () => nodes_under(form).filter(v => (v.tag === 'button') && v.props.disabled).map(text_of),
        tick: () => nodes_under(form).find(v => (v.props.type === 'checkbox')),
        type: async function (name, text, at = 0) {
            const node = named('input', name)[at];
            node.value = '';
            await tell(node, 'input');
            for (const letter of text) {
                node.value += letter;
                await tell(node, 'input');
            }
        },
        paste: (name, text) => tell(named('input', name)[0], 'paste', {clipboardData: {getData: () => text}}),
        set_tick: function (on) {
            const node = nodes_under(form).find(v => (v.props.type === 'checkbox'));
            node.checked = on;
            return tell(node, 'change');
        },
        set_radio: v => tell(nodes_under(form).find(vv => (vv.props.type === 'radio') && (vv.value === v)), 'change'),
        pick: function (name, value) {
            const [node] = named('select', name);
            node.value = value;
            return tell(node, 'change');
        },
        press: function (name, at = 0) {
            const node = named('button', name)[at];
            assert.ok((node !== undefined) && !node.props.disabled, `${name} is there to press: ${text_of(form)}`);
            return (node.props.type === 'submit') ? tell(form, 'submit') : tell(node, 'click');
        },
        press_enter: () => tell(form, 'submit'),
        press_key: v => tell(form, 'keydown', {key: v}),
    };
}

// One element, or one text, with as much of a browser's as vue and the form ask of it
function node_make(tag, text)
{
    const out = {
        tag,
        text,
        value: '',
        checked: false,
        props: {},
        nodes: [],
        heard: {},
        parentNode: null,
        addEventListener: function (name, handler) {
            out.heard[name] = [...(out.heard[name] || []), handler];
        },
        classList: {contains: v => has_class(out, v)},
        closest: v => (has_class(out, v.slice(1)) ? out : out.parentNode.closest(v)),
        focus: function () {
            keys_at = out;
        },
        getRootNode: () => out,
        querySelector: v => out.querySelectorAll(v)[0],
        querySelectorAll: v => nodes_under(out).filter(vv => has_class(vv, v.slice(1))),
    };
    if (tag === 'select') {
        select_value_define(out);
    }
    return out;
}

// A select has the value of the option picked in it
function select_value_define(node)
{
    let picked = -1;

    Object.defineProperties(node, {
        options: {get: () => nodes_under(node).filter(v => (v.tag === 'option'))},
        selectedIndex: {
            get: () => picked,
            set: function (at) {
                picked = at;
                for (const [i, option] of node.options.entries()) {
                    option.selected = (i === at);
                }
            },
        },
        value: {
            get: () => ((node.options[picked] === undefined) ? '' : node.options[picked].value),
            set: function (value) {
                node.selectedIndex = node.options.findIndex(v => (v.value === value));
            },
        },
    });
}

function has_class(node, name)
{
    return String(node.props.class).split(' ').includes(name);
}

function node_remove(node)
{
    if (node.parentNode !== null) {
        node.parentNode.nodes = node.parentNode.nodes.filter(v => (v !== node));
        node.parentNode = null;
    }
}

function nodes_under(node)
{
    return node.nodes.flatMap(v => [v, ...nodes_under(v)]);
}

function text_of(node)
{
    return [node, ...nodes_under(node)].map(v => v.text).join(' ').replace(/\s+/g, ' ').trim();
}
