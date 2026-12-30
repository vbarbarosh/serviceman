const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const timers = require('timers/promises');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const DOTS = '•'.repeat(8);

// A program on vps1 with one variable, behind no wall
const PROGRAM = {name: 'notes', type: 'shell', image: null, app_folder: null, socket: null, remotes: ['vps1'], runs_in: 'machine', auth: null};
const IMAGE = Object.assign({}, PROGRAM, {type: 'docker', image: 'notes:1', runs_in: 'container'});
const COMPOSE = Object.assign({}, IMAGE, {image: null});
const PAGE = Object.assign({}, PROGRAM, {type: 'files', runs_in: null, auth: 'authwall'});
const ENTRY = {name: 'notes', env: {MODE: 'production'}};
const MODE = {key: 'env:MODE', kind: 'env', name: 'MODE', value: 'production'};
const KEPT = {key: 'kept:APP_TOKEN', kind: 'kept', name: 'APP_TOKEN', length: 40};
const SHOP = {server: 'postgresql-1', database: 'shop', env: 'DATABASE_URL'};

const READ_CONFIG = 'GET /api/v1/config';
const READ_SECRETS = 'GET /api/v1/secrets';
const READ_DATABASES = 'GET /api/v1/databases';
const READ_STATUS = 'GET /api/v1/status';
const PUT_ENTRY = 'PUT /api/v1/services/notes';
const PUT_ENV = 'PUT /api/v1/apps/notes/env';
const WHY = 'notes is busy taking its new version: try again when it is done';

test('what a service is given is a row each, and a secret shows its length alone', async function (t) {
    serviceman_as(t, {
        env: [{service: 'notes', name: 'APP_TOKEN', length: 40}, {service: 'shop', name: 'OTHER', length: 3}],
        services: [{service: 'notes', name: 'credentials', length: 1}],
        servers: [server_make('postgresql-1', 'postgresql')],
    });
    const entry = {name: 'notes', env: {MODE: 'production', OLD_TOKEN: 'hunter2', PIN_TOKEN: '7'}, databases: [SHOP], folders: [{path: null, env: 'FILES_DIR'}, {path: '/srv/photos', env: 'PHOTOS_DIR'}]};
    const page = await card_open(t, {entry});
    assert.deepStrictEqual(rows_said(page), {
        MODE: 'production',
        OLD_TOKEN: `${DOTS} 7 characters`,
        PIN_TOKEN: `${DOTS} 1 character`,
        APP_TOKEN: `${DOTS} 40 characters`,
        DATABASE_URL: 'shop · postgresql-1 on vps1',
        FILES_DIR: 'data/notes/files · kept for it on vps1',
        PHOTOS_DIR: '/srv/photos · on vps1',
        credentials: `${DOTS} 1 character · read with secrets credentials`,
    });
    const drawn = await card_drawn(page);
    assert.strictEqual(drawn.includes('hunter2'), false);
    assert.ok(drawn.includes('<h2>Variables</h2>'));

    // In a container a folder is where it is mounted
    const inside = await card_open(t, {entry, view: IMAGE});
    assert.deepStrictEqual([rows_said(inside).FILES_DIR, rows_said(inside).PHOTOS_DIR], ['/data/files · kept for it on vps1', '/data/files-2 · /srv/photos on vps1']);
});

// The save of the entry restarts nothing by itself: the page does, once
test('a new plain variable is written into the entry, and what is up is restarted by the page', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    page.vm.click_add('env');
    await save(page, serviceman, {kind: 'env', was: null, rows: [asked('THEME', 'dark', false)]});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY]);
    assert.deepStrictEqual(serviceman.sent[PUT_ENTRY], {service: {name: 'notes', env: {MODE: 'production', THEME: 'dark'}}});
    assert.deepStrictEqual(told(page), ['saved', 'restart']);
    assert.strictEqual(page.vm.open.key, '', 'the form is closed');
});

// Its own door restarts the app with it: a second restart would drop who came meanwhile
test('a new secret is kept out of the config, by a call that restarts the app itself', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    await save(page, serviceman, {kind: 'env', was: null, rows: [asked('APP_TOKEN', 'hunter2', true)]});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENV, READ_SECRETS]);
    assert.deepStrictEqual(serviceman.sent[PUT_ENV], {APP_TOKEN: 'hunter2'});
    assert.deepStrictEqual(told(page), ['saved']);
    assert.strictEqual(rows_said(page).APP_TOKEN, `${DOTS} 7 characters`, 'its row is there at once');
});

// The other way round the app would start with the secret and without the rest
test('of a plain variable and a secret asked at once the entry goes first', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    const change = {kind: 'env', was: null, rows: [asked('APP_TOKEN', 'hunter2', true), asked('THEME', 'dark', false)]};
    await save(page, serviceman, change);
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY, PUT_ENV, READ_SECRETS, READ_STATUS]);
    assert.deepStrictEqual(told(page), ['saved'], 'it came up with both');

    // Where the save of the entry left it down, its door keeps the secret and starts nothing
    const down = serviceman_as(t, {phase: 'stopped'});
    const other = await card_open(t, {});
    await save(other, down, change);
    assert.deepStrictEqual(told(other), ['saved', 'restart']);
});

// Taken out of the config first, a value that is refused then would be nowhere
test('a plain variable made a secret is kept before it leaves the config', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    page.vm.click_change(MODE);
    await save(page, serviceman, {kind: 'env', was: MODE, rows: [asked('MODE', 'production', true)]});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENV, PUT_ENTRY, READ_SECRETS, READ_STATUS]);
    assert.deepStrictEqual([serviceman.sent[PUT_ENV], serviceman.sent[PUT_ENTRY]], [{MODE: 'production'}, {service: {name: 'notes'}}]);
    assert.deepStrictEqual(told(page), ['saved']);
});

test('a row taken away is one call: the entry for a plain variable, its own door for a secret', async function (t) {
    const serviceman = serviceman_as(t, {env: [{service: 'notes', name: 'APP_TOKEN', length: 40}]});
    const page = await card_open(t, {});
    await save(page, serviceman, {kind: 'drop', was: KEPT});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENV, READ_SECRETS]);
    assert.deepStrictEqual(serviceman.sent[PUT_ENV], {APP_TOKEN: null});
    assert.deepStrictEqual(Object.keys(rows_said(page)), ['MODE']);
    await save(page, serviceman, {kind: 'drop', was: MODE});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY]);
    assert.deepStrictEqual(serviceman.sent[PUT_ENTRY], {service: {name: 'notes'}});
    assert.deepStrictEqual(told(page), ['saved', 'saved', 'restart']);
});

test('a folder and a database are written into the entry, and what is up is restarted', async function (t) {
    for (const change of [{kind: 'folder', was: null, folder: {path: null, env: 'FILES_DIR'}}, {kind: 'database', was: null, pick: SHOP}]) {
        const serviceman = serviceman_as(t, {servers: [server_make('postgresql-1', 'postgresql')]});
        const page = await card_open(t, {});
        await save(page, serviceman, change);
        assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY], change.kind);
        assert.deepStrictEqual(told(page), ['saved', 'restart'], change.kind);
    }
});

// A visitor wakes one that sleeps, and one a person stopped stays stopped: neither is started
// because a variable of it was written
test('an app that is not up is not restarted, whatever is changed', async function (t) {
    const changes = [
        {kind: 'env', was: null, rows: [asked('THEME', 'dark', false)]},
        {kind: 'env', was: null, rows: [asked('THEME', 'dark', false), asked('APP_TOKEN', 'hunter2', true)]},
        {kind: 'env', was: MODE, rows: [asked('MODE', 'production', true)]},
        {kind: 'folder', was: null, folder: {path: null, env: 'FILES_DIR'}},
        {kind: 'drop', was: MODE},
    ];
    for (const stands of ['asleep', 'stopped', 'failed', 'away']) {
        for (const change of changes) {
            const serviceman = serviceman_as(t, {phase: 'stopped'});
            const page = await card_open(t, {stands});
            await save(page, serviceman, change);
            assert.deepStrictEqual(told(page), ['saved'], `${stands}: ${JSON.stringify(change)}`);
        }
    }
});

test('what is saved as it was writes nothing and restarts nothing', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    await save(page, serviceman, {kind: 'env', was: MODE, rows: [asked('MODE', 'production', false)]});
    assert.deepStrictEqual([serviceman.asked, told(page)], [[READ_CONFIG], ['saved']]);
});

test('a secret the program reads by name goes through the secrets\' door and needs no restart', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    const door = 'POST /api/v1/secrets';
    const cases = [
        [{kind: 'secret', was: null, name: 'credentials', value: 'hunter2', copy_from: ''}, {service: 'notes', name: 'credentials', value: 'hunter2'}],
        [{kind: 'secret', was: null, name: 'mail', value: '', copy_from: 'smtp'}, {service: 'notes', name: 'mail', copy_from: 'smtp'}],
        [{kind: 'drop', was: {kind: 'secret', name: 'credentials', length: 7}}, {service: 'notes', name: 'credentials', value: ''}],
    ];
    for (const [change, sent] of cases) {
        await save(page, serviceman, change);
        assert.deepStrictEqual([serviceman.asked, serviceman.sent[door]], [[door], sent]);
    }
    assert.deepStrictEqual(told(page), ['saved', 'saved', 'saved']);
});

test('a store for each user needs no restart where the save left the app up', async function (t) {
    const change = {kind: 'store', was: null, store: {server: 'couchdb-1'}};
    for (const [phase, expected] of [['running', ['saved']], ['stopped', ['saved', 'restart']]]) {
        const serviceman = serviceman_as(t, {phase});
        const page = await card_open(t, {view: Object.assign({}, PROGRAM, {auth: 'authwall'})});
        await save(page, serviceman, change);
        assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY, READ_STATUS]);
        assert.deepStrictEqual(serviceman.sent[PUT_ENTRY].service.store, {server: 'couchdb-1'});
        assert.deepStrictEqual(told(page), expected, phase);
    }
});

// What was typed is a person's work: the form stays, with why over its buttons
test('what serviceman refuses is said in the form, which stays open, and nobody is told of a save', async function (t) {
    const serviceman = serviceman_as(t, {refused: {[PUT_ENTRY]: WHY}});
    const page = await card_open(t, {});
    page.vm.click_add('env');
    page.vm.typed(true);
    const change = {kind: 'env', was: null, rows: [asked('THEME', 'dark', false)]};
    await save(page, serviceman, change);
    assert.deepStrictEqual([page.vm.open.key, page.vm.busy, page.vm.off, told(page)], ['new', false, true, []]);
    assert.ok((await card_drawn(page)).includes(`role="alert">${WHY}<`));

    // Pressed again once it is free, it is saved and restarted as if nothing had been
    serviceman.refused = {};
    await save(page, serviceman, change);
    assert.deepStrictEqual([page.vm.open.key, page.vm.trouble, page.vm.off, told(page)], ['', '', false, ['saved', 'restart']]);
});

// What went in with it stayed in the config, unsaid by the card, and Cancel left it there
test('a secret refused takes what was asked with it out of the config again', async function (t) {
    const serviceman = serviceman_as(t, {refused: {[PUT_ENV]: WHY}});
    const page = await card_open(t, {});
    page.vm.click_add('env');
    const change = {kind: 'env', was: null, rows: [asked('THEME', 'dark', false), asked('APP_TOKEN', 'hunter2', true)]};
    await save(page, serviceman, change);
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY, PUT_ENV, PUT_ENTRY]);
    assert.deepStrictEqual([page.vm.open.key, page.vm.trouble, serviceman.entry, told(page)], ['new', WHY, ENTRY, []]);
    serviceman.refused = {};
    await save(page, serviceman, change);
    assert.deepStrictEqual([page.vm.open.key, serviceman.entry.env, serviceman.sent[PUT_ENV]], ['', {MODE: 'production', THEME: 'dark'}, {APP_TOKEN: 'hunter2'}]);
});

// Its door has started it twice by then, with the variable that is out of the config again
test('an app that does not start with a secret is started once more where a variable went in with it', async function (t) {
    const both = [asked('THEME', 'dark', false), asked('APP_TOKEN', 'hunter2', true)];
    for (const [rows, expected] of [[both, ['restart']], [both.slice(1), []]]) {
        const serviceman = serviceman_as(t, {refused: {[PUT_ENV]: WHY}, status: 502});
        const page = await card_open(t, {});
        await save(page, serviceman, {kind: 'env', was: null, rows});
        assert.deepStrictEqual([page.vm.trouble, serviceman.entry, told(page)], [WHY, ENTRY, expected]);
    }
});

// All of it was written: what fails after is no failure of the save
test('what cannot be read once a secret is written is no refusal of it', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    serviceman.refused = {[READ_SECRETS]: 'the disk of the state folder is full', [READ_STATUS]: 'the disk of the state folder is full'};
    await save(page, serviceman, {kind: 'env', was: null, rows: [asked('APP_TOKEN', 'hunter2', true)]});
    assert.deepStrictEqual([page.vm.trouble, page.vm.open.key, told(page)], ['', '', ['saved']]);
    assert.strictEqual(page.vm.unread, 'What is kept for it could not be read: the disk of the state folder is full');
});

test('a value that is refused as a secret stays in the config', async function (t) {
    const serviceman = serviceman_as(t, {refused: {[PUT_ENV]: WHY}});
    const page = await card_open(t, {});
    page.vm.click_change(MODE);
    await save(page, serviceman, {kind: 'env', was: MODE, rows: [asked('MODE', 'production', true)]});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENV]);
    assert.deepStrictEqual([page.vm.open.key, page.vm.trouble, serviceman.entry], ['env:MODE', WHY, ENTRY]);
});

test('a row gone from the config meanwhile is said, and nothing is written', async function (t) {
    const serviceman = serviceman_as(t, {entry: {name: 'notes'}});
    const page = await card_open(t, {});
    page.vm.click_change(MODE);
    await save(page, serviceman, {kind: 'env', was: MODE, rows: [asked('MODE', 'test', false)]});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG]);
    assert.deepStrictEqual([page.vm.trouble, told(page)], ['MODE is not there any more: it was changed elsewhere meanwhile', []]);
});

// Its own env file has its variables: serviceman writes a database into it and nothing else
test('a compose folder is offered a database alone, and is started again by the save itself', async function (t) {
    const serviceman = serviceman_as(t, {entry: {name: 'notes'}, servers: [server_make('postgresql-1', 'postgresql')]});
    const page = await card_open(t, {view: COMPOSE, entry: {name: 'notes'}});
    const drawn = await card_drawn(page);
    assert.deepStrictEqual(buttons_of(drawn).map(v => v.name), ['+ Database', 'Files']);
    assert.ok(drawn.includes('<h2>Variables</h2>') && drawn.includes('None yet: a database comes to it as a variable, its URL.'));
    await save(page, serviceman, {kind: 'database', was: null, pick: SHOP});
    assert.deepStrictEqual(serviceman.asked, [READ_CONFIG, PUT_ENTRY]);
    assert.deepStrictEqual(told(page), ['saved']);
});

test('an image is offered a variable, a folder and a database, and its secrets are not asked for', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {view: IMAGE});
    assert.deepStrictEqual(page.vm.adds.map(v => v.label), ['Variable', 'Folder', 'Database']);
    assert.deepStrictEqual(serviceman.asked, []);
    page.vm.click_add('env');
    assert.strictEqual(page.vm.form.keeps, false, 'nothing of an image is kept out of the config');
});

// Nothing of a page reads a variable; its script in a browser reads a store
test('a page behind a wall is offered a store for each user, and its card is called Data', async function (t) {
    const serviceman = serviceman_as(t, {entry: {name: 'notes'}, servers: [server_make('couchdb-1', 'couchdb'), server_make('postgresql-1', 'postgresql')]});
    const page = await card_open(t, {view: PAGE, entry: {name: 'notes'}, stands: 'served'});
    const drawn = await card_drawn(page);
    assert.ok(drawn.includes('<h2>Data</h2>'));
    assert.deepStrictEqual(buttons_of(drawn).map(v => v.name), ['+ Store for each user']);
    page.vm.click_add('database');
    assert.deepStrictEqual([page.vm.form.groups, page.vm.form.couches.map(v => v.name), page.vm.form.when], [[], ['couchdb-1'], '']);
    await settled();
    await save(page, serviceman, {kind: 'store', was: null, store: {server: 'couchdb-1'}});
    assert.deepStrictEqual([serviceman.entry, told(page)], [{name: 'notes', store: {server: 'couchdb-1'}}, ['saved']]);

    page.props.entry = serviceman.entry;
    await nextTick();
    assert.deepStrictEqual(rows_said(page), {'/_couch': 'a database for each user · couchdb-1 on vps1'});
    assert.deepStrictEqual(page.vm.adds, [], 'one is all it can have');
});

test('a page with no CouchDB that is up is told what a store needs', async function (t) {
    serviceman_as(t, {servers: [server_make('couchdb-1', 'couchdb', {phase: 'stopped'})]});
    const page = await card_open(t, {view: PAGE, entry: {name: 'notes'}, stands: 'served'});
    assert.deepStrictEqual(page.vm.adds, []);
    assert.ok((await card_drawn(page)).includes('needs a CouchDB that is up: the Databases page makes one.'));
});

// A pencil pressed on another row would close the form, and what was typed in it would be gone
test('every pencil is greyed while something is typed, here or in the card beside', async function (t) {
    serviceman_as(t, {});
    const page = await card_open(t, {});
    const free = ['+ Variable', '+ Folder', '+ Database', 'Change MODE', 'Take MODE away'];
    async function greyed() {
        return buttons_of(await card_drawn(page)).filter(v => v.is_disabled).map(v => v.name);
    }
    assert.deepStrictEqual(await greyed(), []);
    page.vm.click_change(MODE);
    assert.deepStrictEqual(await greyed(), [], 'a form only opened locks nothing');
    page.vm.typed(true);
    assert.deepStrictEqual(await greyed(), free);
    page.vm.close();
    assert.deepStrictEqual(await greyed(), []);
    assert.deepStrictEqual(page.emitted, [['changed', true], ['changed', false]], 'and the card beside is told');
    page.props.locked = true;
    assert.deepStrictEqual(await greyed(), free);
});

test('while a change is on its way every button waits for it', async function (t) {
    const serviceman = serviceman_as(t, {});
    const page = await card_open(t, {});
    const {promise, resolve} = Promise.withResolvers();
    page.vm.click_add('env');
    serviceman.held = promise;
    const saving = page.vm.save({kind: 'env', was: null, rows: [asked('THEME', 'dark', false)]});
    await settled();
    const buttons = buttons_of(await card_drawn(page));
    for (const name of ['+ Variable', 'Change MODE', 'Take MODE away', 'Cancel', 'Add']) {
        assert.strictEqual(buttons.find(v => (v.name === name)).is_disabled, true, name);
    }
    resolve();
    await saving;
    assert.strictEqual(page.vm.off, false);
});

test('one form is open at a time, and its own pencil closes it', async function (t) {
    serviceman_as(t, {env: [{service: 'notes', name: 'APP_TOKEN', length: 40}]});
    const page = await card_open(t, {});
    page.vm.click_change(MODE);
    page.vm.click_change(KEPT);
    assert.deepStrictEqual([page.vm.open.key, page.vm.open.kind], ['kept:APP_TOKEN', 'env']);
    page.vm.open_as(KEPT.key, 'drop', KEPT);
    assert.deepStrictEqual([page.vm.open.key, page.vm.open.kind], ['kept:APP_TOKEN', 'drop'], '× beside the pencil is another form');
    page.vm.open_as(KEPT.key, 'drop', KEPT);
    assert.strictEqual(page.vm.open.key, '');
});

test('a form is told what the other rows fill, and what its button leads to', async function (t) {
    serviceman_as(t, {env: [{service: 'notes', name: 'APP_TOKEN', length: 40}], services: [{service: 'notes', name: 'credentials', length: 12}], servers: [server_make('postgresql-1', 'postgresql')]});
    const page = await card_open(t, {entry: Object.assign({}, ENTRY, {databases: [SHOP], folders: [{path: null, env: 'FILES_DIR'}]})});
    page.vm.click_add('folder');
    const taken = ['MODE', 'APP_TOKEN', 'DATABASE_URL', 'FILES_DIR', 'secret:credentials', 'database:postgresql-1/shop'];
    assert.deepStrictEqual([page.vm.form.taken, page.vm.form.index, page.vm.form.when], [taken, 1, 'notes restarts']);
    page.vm.click_change(MODE);
    assert.deepStrictEqual(page.vm.form.taken, taken.slice(1), 'its own name is free to it');
    page.props.stands = 'asleep';
    await nextTick();
    assert.strictEqual(page.vm.form.when, 'at its next start');
});

// The form that asks which database says why there is none to pick: said twice, it reads as two
// troubles
test('a database it has is not said to be gone in its form while the databases are not read', async function (t) {
    serviceman_as(t, {refused: {[READ_DATABASES]: 'docker does not answer'}});
    const page = await card_open(t, {entry: Object.assign({}, ENTRY, {databases: [SHOP]})});
    page.vm.click_change(page.vm.rows.find(v => (v.kind === 'database')));
    await settled();
    const drawn = await card_drawn(page);
    assert.ok(drawn.includes('The databases could not be read: docker does not answer'));
    assert.deepStrictEqual([drawn.includes('not there now'), buttons_of(drawn).some(v => (v.name === 'Save'))], [false, false]);
});

test('each thing that could not be read is a line with its own Try again, said once', async function (t) {
    const refused = {[READ_SECRETS]: 'the disk of the state folder is full', [READ_DATABASES]: 'docker does not answer'};
    serviceman_as(t, {refused});
    const page = await card_open(t, {entry: Object.assign({}, ENTRY, {databases: [SHOP]})});
    const drawn = await card_drawn(page);
    assert.ok(drawn.includes('What is kept for it could not be read: the disk of the state folder is full'));
    assert.ok(drawn.includes('The databases could not be read: docker does not answer'));
    assert.strictEqual(buttons_of(drawn).filter(v => (v.name === 'Try again')).length, 2);
    page.vm.click_add('database');
    await settled();
    const asking = await card_drawn(page);
    assert.strictEqual(asking.split('docker does not answer').length - 1, 1);
    assert.strictEqual(buttons_of(asking).filter(v => (v.name === 'Try again')).length, 1);
});

test('a database that will not reach the app as it is says why in its row', async function (t) {
    const entry = Object.assign({}, ENTRY, {databases: [SHOP]});
    const adminer = Object.assign({}, IMAGE, {image: 'adminer:5'});
    const cases = [
        [[], PROGRAM, ' · not there now: its next start stops with that'],
        [[server_make('postgresql-1', 'postgresql', {phase: 'stopped'})], PROGRAM, ' · not up: its next start stops with that'],
        [[server_make('postgresql-1', 'postgresql', {remote: 'vps2', title: 'vps2'})], PROGRAM, ' · not brought here: its next start stops with that'],
        [[server_make('postgresql-1', 'postgresql', {databases: [{name: 'shop', user: null}]})], PROGRAM, ' · made outside serviceman: its next start stops with that'],
        [[server_make('postgresql-1', 'postgresql')], adminer, ' · Adminer opens on it only behind a wall: Address, on the left'],
        [[server_make('postgresql-1', 'mongodb')], adminer, ' · Adminer opens SQL databases, not MongoDB'],
        [[server_make('postgresql-1', 'postgresql')], Object.assign({}, adminer, {auth: 'authwall'}), ''],
        [[server_make('postgresql-1', 'postgresql')], PROGRAM, ''],
    ];
    for (const [servers, view, bad] of cases) {
        serviceman_as(t, {servers});
        const page = await card_open(t, {view, entry});
        assert.strictEqual(page.vm.said['database:0'].bad, bad);
    }
});

test('why there is no database to pick is said by what there is', async function (t) {
    const cases = [
        [[], PROGRAM, 'No database on vps1, or brought to it, to pick.'],
        [[server_make('postgresql-1', 'postgresql')], PROGRAM, 'It has every database it reaches already.', [SHOP]],
        [[server_make('postgresql-1', 'postgresql', {remote: 'vps2', title: 'vps2', forwards: [{label: 'postgresql-1 → vps1', to: {remote: 'vps1', here: false, port: 41500, socket: null, host: null}, off: false}]})], IMAGE, 'shop on postgresql-1 is brought to vps1\'s 127.0.0.1, which a container does not reach: a program there picks it.'],
    ];
    for (const [servers, view, said, databases] of cases) {
        serviceman_as(t, {servers});
        const page = await card_open(t, {view, entry: Object.assign({}, ENTRY, {databases})});
        page.vm.click_add('database');
        await settled();
        assert.strictEqual(page.vm.form.none, said);
        assert.ok((await card_drawn(page)).includes(said));
    }
});

test('a service that is given nothing is told what it could be', async function (t) {
    serviceman_as(t, {});
    const page = await card_open(t, {entry: {name: 'notes'}});
    assert.ok((await card_drawn(page)).includes('None yet: a variable is a NAME it reads, with a value.'));
});

async function public_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// One variable as the form asks it
function asked(name, value, secret)
{
    return {name, value, secret};
}

function server_make(name, engine, more)
{
    return Object.assign({name, engine, version: '17', remote: 'vps1', title: 'vps1', phase: 'up', port: 41000, forwards: [], databases: [{name: 'shop', user: 'shop'}]}, more);
}

// serviceman for one test, which keeps what it is sent: the entry of notes and what is kept for it
//
//     refused    {call: words}, the calls it refuses and why; status, how it says so
//     held       a promise every answer waits for
//     asked      what it was asked since it was last looked at: 'PUT /api/v1/services/notes'
//     sent       the body of each call that had one, by the call
function serviceman_as(t, given)
{
    const serviceman = Object.assign({entry: ENTRY, env: [], services: [], servers: [], phase: 'running', refused: {}, status: 409, held: null, asked: [], sent: {}}, given);
    const before = globalThis.fetch;
    globalThis.fetch = async function (address, options) {
        const {method, body} = Object.assign({method: 'GET'}, options);
        const call = `${method} ${address}`;
        serviceman.asked.push(call);
        await serviceman.held;
        if (serviceman.refused[call] !== undefined) {
            return {ok: false, status: serviceman.status, json: async () => ({error: serviceman.refused[call]})};
        }
        if (body !== undefined) {
            serviceman.sent[call] = JSON.parse(body);
        }
        if (call === PUT_ENTRY) {
            serviceman.entry = serviceman.sent[call].service;
        }
        if (call === PUT_ENV) {
            const changes = serviceman.sent[call];
            const written = Object.keys(changes).filter(v => (changes[v] !== null));
            serviceman.env = [...serviceman.env.filter(v => (Object.hasOwn(changes, v.name) === false)), ...written.map(v => ({service: 'notes', name: v, length: changes[v].length}))];
        }
        const answer = {
            '/api/v1/config': {text: JSON.stringify({services: [serviceman.entry]})},
            '/api/v1/secrets': {global: [{name: 'smtp'}], services: serviceman.services, env: serviceman.env},
            '/api/v1/databases': {servers: serviceman.servers},
            '/api/v1/status': {services: [{name: 'notes', phase: serviceman.phase}]},
        }[address];
        return {ok: true, status: 200, json: async () => (answer || {})};
    };
    t.after(() => (globalThis.fetch = before));
    return serviceman;
}

// The card of notes as its page gives it: a program that is up where nothing else is said
async function card_open(t, given)
{
    const page = component_live(await public_of('service_variables'), Object.assign({view: PROGRAM, entry: ENTRY, stands: 'up'}, given));
    t.after(page.close);
    await settled();
    return page;
}

// What a form asked, with the calls it leads to and no other left in `asked`
async function save(page, serviceman, change)
{
    await settled();
    serviceman.asked.length = 0;
    await page.vm.save(change);
    await nextTick();
}

// What the card told its page, but for whether something is typed
function told(page)
{
    return page.emitted.map(v => v[0]).filter(v => (v !== 'changed'));
}

// What each row says after its name, by the name
function rows_said(page)
{
    return Object.fromEntries(page.vm.rows.map(function (row) {
        const {code, text, bad} = page.vm.said[row.key];
        return [row.name, `${code}${text}${bad}`];
    }));
}

// The card as it is drawn with what the live one holds now
async function card_drawn(page)
{
    await nextTick();
    const component = Object.assign({}, await public_of('service_variables'), {created: undefined, data: () => Object.assign({}, page.vm.$data)});
    const html = await renderToString(createSSRApp(component, Object.assign({}, page.props)));
    return html.replace(/<!--.*?-->/gs, '').replace(/&#39;/g, '\'');
}

// The buttons drawn, by the words on each or, where it has a picture alone, by its label
function buttons_of(html)
{
    return Array.from(html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)).map(function ([, attributes, inside]) {
        const label = /aria-label="([^"]*)"/.exec(attributes);
        return {name: (label === null) ? inside.replace(/<[^>]*>/g, '') : label[1], is_disabled: / disabled(?=[ =]|$)/.test(attributes)};
    });
}

async function settled()
{
    for (let i = 0; i < 5; i++) {
        await timers.setImmediate();
    }
    await nextTick();
}
