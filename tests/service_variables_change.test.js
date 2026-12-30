const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const DOTS = '•'.repeat(8);

// One of each kind of row, as the config has them
const NOTES = {
    name: 'notes',
    type: 'shell',
    env: {MODE: 'production', LOCALE: 'en', LEVEL: 'info'},
    databases: [{server: 'postgresql-1', database: 'notes', env: 'DATABASE_URL'}, {server: 'mongodb-1', database: 'events', env: 'MONGODB_URL'}],
    folders: [{path: null, env: 'FILES_DIR'}, {path: '/srv/photos', env: 'PHOTOS_DIR'}],
    store: {server: 'couchdb-1'},
    publish: {hosts: ['notes.localhost'], port: 8080},
};

test('a new plain variable goes under the ones it has, and nothing is kept out of the config', async function () {
    const {service, kept} = await changed(NOTES, {kind: 'env', was: null, rows: [asked('THEME', 'dark', false)]});
    assert.deepStrictEqual(Object.entries(service.env), [['MODE', 'production'], ['LOCALE', 'en'], ['LEVEL', 'info'], ['THEME', 'dark']]);
    assert.deepStrictEqual(Object.assign({}, service, {env: NOTES.env}), NOTES, 'the rest of its entry is as it was');
    assert.strictEqual(kept, null);
});

// Pasted together from one env file, each goes where it belongs
test('a secret and a plain variable asked at once go one out of the config and one into it', async function () {
    const {service, kept} = await changed(NOTES, {kind: 'env', was: null, rows: [asked('APP_TOKEN', 'hunter2', true), asked('THEME', 'dark', false)]});
    assert.strictEqual(service.env.THEME, 'dark');
    assert.deepStrictEqual(kept, {APP_TOKEN: 'hunter2'});
    assert.strictEqual(JSON.stringify(service).includes('hunter2'), false, 'the config never has the secret');
});

test('an entry that never had a variable, a database or a folder is given its first', async function () {
    const bare = {name: 'notes', type: 'shell'};
    assert.deepStrictEqual(await changed(bare, {kind: 'env', was: null, rows: [asked('MODE', 'production', false)]}), {service: {name: 'notes', type: 'shell', env: {MODE: 'production'}}, kept: null});
    assert.deepStrictEqual((await changed(bare, {kind: 'database', was: null, pick: NOTES.databases[0]})).service, {name: 'notes', type: 'shell', databases: [NOTES.databases[0]]});
    assert.deepStrictEqual((await changed(bare, {kind: 'folder', was: null, folder: NOTES.folders[0]})).service, {name: 'notes', type: 'shell', folders: [NOTES.folders[0]]});
    assert.deepStrictEqual(await changed(bare, {kind: 'env', was: null, rows: [asked('APP_TOKEN', 'hunter2', true)]}), {service: null, kept: {APP_TOKEN: 'hunter2'}});
    assert.deepStrictEqual(bare, {name: 'notes', type: 'shell'}, 'what it was given is not touched');
});

test('a plain variable changed, or under another name, stays in its place', async function () {
    const was = await row_of(NOTES, 'env:LOCALE');
    const valued = await changed(NOTES, {kind: 'env', was, rows: [asked('LOCALE', 'de', false)]});
    assert.deepStrictEqual(Object.entries(valued.service.env), [['MODE', 'production'], ['LOCALE', 'de'], ['LEVEL', 'info']]);
    const renamed = await changed(NOTES, {kind: 'env', was, rows: [asked('LANGUAGE', 'en', false)]});
    assert.deepStrictEqual(Object.entries(renamed.service.env), [['MODE', 'production'], ['LANGUAGE', 'en'], ['LEVEL', 'info']]);
});

// Left in the config, its value would go on standing in serviceman.json
test('a plain variable made a secret leaves the config and is kept out of it', async function () {
    const {service, kept} = await changed(NOTES, {kind: 'env', was: await row_of(NOTES, 'env:LOCALE'), rows: [asked('LOCALE', 'en', true)]});
    assert.deepStrictEqual(service.env, {MODE: 'production', LEVEL: 'info'});
    assert.deepStrictEqual(kept, {LOCALE: 'en'});
});

test('a variable kept out of the config is typed anew or taken away with the config left alone', async function () {
    const was = {key: 'kept:APP_TOKEN', kind: 'kept', name: 'APP_TOKEN', length: 40};
    assert.deepStrictEqual(await changed(NOTES, {kind: 'env', was, rows: [asked('APP_TOKEN', 'hunter3', true)]}), {service: null, kept: {APP_TOKEN: 'hunter3'}});
    assert.deepStrictEqual(await changed(NOTES, {kind: 'drop', was}), {service: null, kept: {APP_TOKEN: null}});
});

test('a database and a folder changed stay in their places', async function () {
    const pick = {server: 'postgresql-1', database: 'notes_test', env: 'DATABASE_URL'};
    const database = await changed(NOTES, {kind: 'database', was: await row_of(NOTES, 'database:0'), pick});
    assert.deepStrictEqual(database, {service: Object.assign({}, NOTES, {databases: [pick, NOTES.databases[1]]}), kept: null});
    const folder = {path: '/srv/files', env: 'FILES_DIR'};
    const moved = await changed(NOTES, {kind: 'folder', was: await row_of(NOTES, 'folder:0'), folder});
    assert.deepStrictEqual(moved, {service: Object.assign({}, NOTES, {folders: [folder, NOTES.folders[1]]}), kept: null});
});

test('the last one taken away takes its empty list out of the entry', async function () {
    const {databases, folders, store} = NOTES;
    const small = {name: 'notes', env: {MODE: 'production'}, databases: databases.slice(0, 1), folders: folders.slice(0, 1), store};
    for (const [key, left] of [['env:MODE', 'env'], ['database:0', 'databases'], ['folder:0', 'folders'], ['store', 'store']]) {
        const {service, kept} = await changed(small, {kind: 'drop', was: await row_of(small, key)});
        assert.deepStrictEqual(Object.keys(service), Object.keys(small).filter(v => (v !== left)), key);
        assert.strictEqual(kept, null, key);
    }
    const {service} = await changed(NOTES, {kind: 'drop', was: await row_of(NOTES, 'folder:0')});
    assert.deepStrictEqual(service.folders, [NOTES.folders[1]], 'with another left the list stays');
});

test('a store for each user is set, moved to another CouchDB and taken away', async function () {
    const bare = {name: 'notes', type: 'files'};
    const first = {server: 'couchdb-1'};
    const second = {server: 'couchdb-2'};
    const made = (await changed(bare, {kind: 'store', was: null, store: first})).service;
    assert.deepStrictEqual(made, {name: 'notes', type: 'files', store: first});
    const was = await row_of(made, 'store');
    assert.deepStrictEqual((await changed(made, {kind: 'store', was, store: second})).service, {name: 'notes', type: 'files', store: second});
    assert.deepStrictEqual(await changed(made, {kind: 'drop', was}), {service: bare, kept: null});
});

// Save pressed over what is there already: nothing is written, so nothing restarts
test('what is saved as it was writes nothing', async function () {
    const none = {service: null, kept: null};
    assert.deepStrictEqual(await changed(NOTES, {kind: 'env', was: await row_of(NOTES, 'env:MODE'), rows: [asked('MODE', 'production', false)]}), none);
    assert.deepStrictEqual(await changed(NOTES, {kind: 'database', was: await row_of(NOTES, 'database:1'), pick: Object.assign({}, NOTES.databases[1])}), none);
    assert.deepStrictEqual(await changed(NOTES, {kind: 'folder', was: await row_of(NOTES, 'folder:1'), folder: Object.assign({}, NOTES.folders[1])}), none);
    assert.deepStrictEqual(await changed(NOTES, {kind: 'store', was: await row_of(NOTES, 'store'), store: {server: 'couchdb-1'}}), none);
});

// The page was open while the config was changed elsewhere: written over a list that has moved,
// the change would land on another row
test('a row gone from the config meanwhile is said to be gone', async function () {
    const later = {name: 'notes', env: {MODE: 'production'}, folders: [{path: '/srv/other', env: 'FILES_DIR'}]};
    const changes = [
        [{kind: 'env', was: await row_of(NOTES, 'env:LOCALE'), rows: [asked('LOCALE', 'de', false)]}, 'LOCALE'],
        [{kind: 'drop', was: await row_of(NOTES, 'env:LEVEL')}, 'LEVEL'],
        [{kind: 'database', was: await row_of(NOTES, 'database:0'), pick: NOTES.databases[1]}, 'DATABASE_URL'],
        [{kind: 'drop', was: await row_of(NOTES, 'folder:0')}, 'FILES_DIR'],
    ];
    for (const [change, name] of changes) {
        await assert.rejects(changed(later, change), {message: `${name} is not there any more: it was changed elsewhere meanwhile`});
    }
});

// Taken for the first of the two, the wrong one went
test('one database under two names, and a folder the config says no path of, are told apart', async function () {
    const two = {name: 'notes', databases: [{server: 'mysql-1', database: 'shop', env: 'READ_URL'}, {server: 'mysql-1', database: 'shop', env: 'WRITE_URL'}], folders: [{env: 'FILES_DIR'}]};
    const {service} = await changed(two, {kind: 'drop', was: await row_of(two, 'database:1')});
    assert.deepStrictEqual(service.databases, [two.databases[0]]);
    const folder = await row_of(two, 'folder:0');
    assert.strictEqual(folder.path, null, 'the one kept for it');
    assert.strictEqual((await changed(two, {kind: 'drop', was: folder})).service.folders, undefined);
});

test('a row that only moved in the config is found where it is now', async function () {
    const later = Object.assign({}, NOTES, {databases: NOTES.databases.slice().reverse()});
    const {service} = await changed(later, {kind: 'drop', was: await row_of(NOTES, 'database:0')});
    assert.deepStrictEqual(service.databases, [NOTES.databases[1]]);
});

test('the rows of a service: its variables, its databases, its folders, its store, then its secrets', async function () {
    const service_variable_rows = await public_of('service_variable_rows');
    const rows = service_variable_rows(NOTES, [{name: 'APP_TOKEN', length: 40}], [{name: 'credentials', length: 12}]);
    assert.deepStrictEqual(rows, [
        {key: 'env:MODE', kind: 'env', name: 'MODE', value: 'production'},
        {key: 'env:LOCALE', kind: 'env', name: 'LOCALE', value: 'en'},
        {key: 'env:LEVEL', kind: 'env', name: 'LEVEL', value: 'info'},
        {key: 'kept:APP_TOKEN', kind: 'kept', name: 'APP_TOKEN', length: 40},
        {key: 'database:0', kind: 'database', name: 'DATABASE_URL', server: 'postgresql-1', database: 'notes'},
        {key: 'database:1', kind: 'database', name: 'MONGODB_URL', server: 'mongodb-1', database: 'events'},
        {key: 'folder:0', kind: 'folder', name: 'FILES_DIR', path: null, index: 0},
        {key: 'folder:1', kind: 'folder', name: 'PHOTOS_DIR', path: '/srv/photos', index: 1},
        {key: 'store', kind: 'store', name: '/_couch', server: 'couchdb-1'},
        {key: 'secret:credentials', kind: 'secret', name: 'credentials', length: 12},
    ]);
    assert.deepStrictEqual(service_variable_rows({name: 'notes'}, [], []), [], 'and none for one that is given nothing');
    assert.deepStrictEqual(service_variable_rows({name: 'notes', store: null}, [], []), []);
});

// The app starts with the one kept for it, so the config's value beside it would tell a lie
test('a variable kept for it is one row, though the config has one of its name too', async function () {
    const service_variable_rows = await public_of('service_variable_rows');
    const rows = service_variable_rows({env: {APP_TOKEN: 'old', PORTS: 2}}, [{name: 'APP_TOKEN', length: 40}], []);
    assert.deepStrictEqual(rows, [{key: 'env:PORTS', kind: 'env', name: 'PORTS', value: '2'}, {key: 'kept:APP_TOKEN', kind: 'kept', name: 'APP_TOKEN', length: 40}]);
});

test('a database and a folder with no name of their own in the config have the ones they come in', async function () {
    const service_variable_rows = await public_of('service_variable_rows');
    const rows = service_variable_rows({databases: [{server: 'mysql-1', database: 'shop'}], folders: [{path: '/srv/photos'}]}, [], []);
    assert.deepStrictEqual(rows.map(v => v.name), ['DATABASE_URL', 'FILES_DIR']);
});

test('the lines of an env file are read whole, and what is no variable is left out', async function () {
    const env_lines_read = await public_of('env_lines_read');
    const text = [
        '# of the shop',
        'MODE=production',
        '',
        'export THEME="dark blue"',
        '  LOCALE = \'en\'  ',
        'TITLE="My notes" # over every page',
        '#LEVEL=debug',
        'QUERY=a=1&b=2',
        'EMPTY=',
        '2ND=no name',
        'no variable at all',
    ].join('\n');
    const expected = [
        {name: 'MODE', value: 'production'},
        {name: 'THEME', value: 'dark blue'},
        {name: 'LOCALE', value: 'en'},
        {name: 'TITLE', value: 'My notes'},
        {name: 'QUERY', value: 'a=1&b=2'},
        {name: 'EMPTY', value: ''},
    ];
    assert.deepStrictEqual(env_lines_read(text), expected);
    assert.deepStrictEqual(env_lines_read(text.replaceAll('\n', '\r\n')), expected, 'the same of a file written on Windows');
    assert.deepStrictEqual(env_lines_read('it\'s="half'), [], 'a quote is no part of a name');
    assert.deepStrictEqual(env_lines_read('SAID="half'), [{name: 'SAID', value: '"half'}], 'a quote that does not close is the value\'s own');
    assert.deepStrictEqual(env_lines_read(''), []);
});

test('a variable is taken for a secret by its name, or by a password in its URL', async function () {
    const env_is_secret = await public_of('env_is_secret');
    for (const name of ['APP_TOKEN', 'token', 'CLIENT_SECRET', 'ADMIN_PASSWORD', 'DB_PASS', 'DB_PWD', 'API_KEY', 'STRIPE_APIKEY', 'KEY', 'AWS_CREDENTIALS']) {
        assert.strictEqual(env_is_secret(name, ''), true, name);
    }
    for (const name of ['MONKEY', 'KEYBOARD', 'PASSAGE', 'MODE', 'COMPASS', '']) {
        assert.strictEqual(env_is_secret(name, 'production'), false, name);
    }
    for (const url of ['postgres://shop:hunter2@db.example.com/shop', 'redis://:hunter2@example.com', 'https://user:hunter2@example.com']) {
        assert.strictEqual(env_is_secret('BACKEND', url), true, url);
    }
    for (const url of ['postgres://shop@db.example.com/shop', 'https://example.com:8443/a', 'https://example.com/?at=12:30@noon']) {
        assert.strictEqual(env_is_secret('BACKEND', url), false, url);
    }
});

test('an app is offered the databases of its own machine, at the address it finds each at', async function () {
    const app_databases = await public_of('app_databases');
    const servers = [
        server_make('postgresql-1', 'postgresql', {port: 41001, databases: [{name: 'shop', user: 'shop'}, {name: 'theirs', user: null}]}),
        server_make('couchdb-1', 'couchdb', {port: 41002}),
        server_make('mysql-1', 'mysql', {databases: []}),
    ];
    const groups = app_databases(servers, app_make('vps1', 'machine'));
    assert.deepStrictEqual(groups.map(v => [v.server, v.label]), [['postgresql-1', 'postgresql-1 · PostgreSQL 17 on vps1'], ['couchdb-1', 'couchdb-1 · CouchDB 17 on vps1']], 'one with no database is no group');
    const [shop, theirs] = groups[0].options;
    assert.deepStrictEqual(shop, {key: 'postgresql-1/shop', label: 'shop · postgresql-1', disabled: false, why: '', server: servers[0], database: servers[0].databases[0], forward: null, reach: false, url: `postgresql://shop:${DOTS}@127.0.0.1:41001/shop`});
    assert.deepStrictEqual([theirs.label, theirs.disabled], ['theirs · postgresql-1, made outside serviceman', true], 'there is no user to hand over');
    assert.strictEqual(groups[1].options[0].url, `http://shop:${DOTS}@127.0.0.1:41002`, 'a CouchDB is given whole, with no database in its URL');

    // A container is on the databases' network, where a server is by its own name and port
    const inside = app_databases(servers, app_make('vps1', 'container'));
    assert.deepStrictEqual(inside.map(v => v.options[0].url), [`postgresql://shop:${DOTS}@serviceman-db-postgresql-1:5432/shop`, `http://shop:${DOTS}@serviceman-db-couchdb-1:5984`]);
});

// The password is serviceman's to give: the page has none to show, not even a wrong one
test('the URL of every engine has dots where its password goes', async function () {
    const app_databases = await public_of('app_databases');
    const servers = ['mysql', 'postgresql', 'couchdb', 'mongodb', 'mariadb'].map(v => server_make(`${v}-1`, v, {}));
    for (const runs_in of ['machine', 'container']) {
        for (const {options} of app_databases(servers, app_make('vps1', runs_in))) {
            assert.strictEqual(new URL(options[0].url).password, encodeURIComponent(DOTS), options[0].url);
        }
    }
});

// A forward brings the port to 127.0.0.1 of the other machine, where a program finds it and a
// container, with a 127.0.0.1 of its own, does not
test('a database of another machine is offered to a program its port is brought to, and to nobody else', async function () {
    const app_databases = await public_of('app_databases');
    const brought = server_make('postgresql-1', 'postgresql', {forwards: [forward_make('vps2', 41500, false)]});

    const [program] = app_databases([brought], app_make('vps2', 'machine'))[0].options;
    assert.deepStrictEqual([program.disabled, program.reach, program.forward, program.label], [false, false, brought.forwards[0], 'shop · postgresql-1, from vps1']);
    assert.strictEqual(program.url, `postgresql://shop:${DOTS}@127.0.0.1:41500/shop`);

    const [container] = app_databases([brought], app_make('vps2', 'container'))[0].options;
    assert.deepStrictEqual([container.disabled, container.reach, container.label], [true, true, 'shop · postgresql-1, on vps1, out of a container\'s reach']);

    const [far] = app_databases([brought], app_make('laptop', 'machine'))[0].options;
    assert.deepStrictEqual([far.disabled, far.reach, far.forward, far.label], [true, false, null, 'shop · postgresql-1, on vps1, not brought here']);
});

test('a forward set aside brings no database, but where another does', async function () {
    const app_databases = await public_of('app_databases');
    const aside = forward_make('vps2', 41500, true);
    const [option] = app_databases([server_make('postgresql-1', 'postgresql', {forwards: [aside]})], app_make('vps2', 'machine'))[0].options;
    assert.deepStrictEqual([option.disabled, option.label], [true, 'shop · postgresql-1, on vps1, its forward set aside']);
    const both = server_make('postgresql-1', 'postgresql', {forwards: [aside, forward_make('vps2', 41600, false)]});
    const [other] = app_databases([both], app_make('vps2', 'machine'))[0].options;
    assert.deepStrictEqual([other.disabled, other.url], [false, `postgresql://shop:${DOTS}@127.0.0.1:41600/shop`]);
});

test('a database whose server is not up is there and cannot be picked', async function () {
    const app_databases = await public_of('app_databases');
    for (const phase of ['starting', 'stopped', 'failed']) {
        const [option] = app_databases([server_make('postgresql-1', 'postgresql', {phase})], app_make('vps1', 'machine'))[0].options;
        assert.deepStrictEqual([option.key, option.disabled], ['postgresql-1/shop', true], phase);
    }
});

async function public_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// What a change of the entry writes, the entry as serviceman's answer has it: read anew
async function changed(entry, change)
{
    const service_variables_change = await public_of('service_variables_change');
    return service_variables_change(structuredClone(entry), change);
}

// The row a pencil was pressed on, as the card drew it
async function row_of(entry, key)
{
    const service_variable_rows = await public_of('service_variable_rows');
    return service_variable_rows(entry, [], []).find(v => (v.key === key));
}

// One variable as the form asks it
function asked(name, value, secret)
{
    return {name, value, secret};
}

// A server of the Databases page on vps1, shop in it
function server_make(name, engine, more)
{
    return Object.assign({name, engine, version: '17', remote: 'vps1', title: 'vps1', phase: 'up', port: 41000, forwards: [], databases: [{name: 'shop', user: 'shop'}]}, more);
}

function forward_make(remote, port, off)
{
    return {label: `postgresql-1 → ${remote}`, to: {remote, here: false, port, socket: null, host: null}, off};
}

function app_make(machine, runs_in)
{
    return {name: 'notes', remotes: [machine], runs_in};
}
