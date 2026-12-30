const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const test = require('node:test');
const {nextTick} = require('vue');

// The list, a server and a database are drawn in one box, and each began where the page before it
// was scrolled to: from the foot of one database the next one opened at its Remove
test('each page of Databases begins at its top, and the list is come back to as it was left', async function (t) {
    const pane = (await import('../src/main/public/databases_pane.js')).default;
    const page = component_live(pane, {place: null, state: null});
    t.after(page.close);
    const box = page.vm.$el;
    box.scrollTop = 140;

    async function open(place) {
        page.props.place = place;
        await nextTick();
        await nextTick();
        return box.scrollTop;
    }

    assert.strictEqual(await open({page: 'database', server: 'main', database: 'chinook'}), 0);
    box.scrollTop = 700;
    assert.strictEqual(await open({page: 'database', server: 'main', database: 'notes'}), 0);
    box.scrollTop = 700;
    assert.strictEqual(await open(null), 140, 'the list, where it was left');
});

// A database's page as the design draws it, read through its own computed parts: its numbers in the
// bar on top, a forward's state as its pill under Reached from, what How an app reaches it says (a
// URL breaking only after its @ and before its /<database>), a CouchDB's store apps among Given to,
// what Remove says, and the steps of one coming up.
test('a database\'s page says each part as drawn', async function () {
    const pane = (await import('../src/main/public/databases_pane.js')).default;
    const engines = [
        {value: 'mongodb', label: 'MongoDB', port: 27017, scheme: 'mongodb', versions: ['8.0'], samples: []},
        {value: 'couchdb', label: 'CouchDB', port: 5984, scheme: 'http', versions: ['3'], samples: []},
        {value: 'postgresql', label: 'PostgreSQL', port: 5432, scheme: 'postgresql', versions: ['17'], samples: [{value: 'sakila', label: 'Sakila'}]},
    ];
    const server = {name: 'mongodb-1', engine: 'mongodb', version: '8.0', sample: '', remote: 'vps1', title: 'vps1', online: true, phase: 'up', said: '', error: null, port: 41337, read_at: null, stores: [],
        forwards: [{label: 'mongodb-1 → vps2', to: {remote: 'vps2', here: false, port: 27018, socket: null, host: null}, off: false, tls: false, allow: []}],
        databases: [
            {name: 'orders', bytes: 1024, tables: 3, apps: ['shop'], envs: {shop: 'MONGODB_URL'}, user: 'orders'},
            {name: 'orders_test', bytes: 2048, tables: 0, apps: [], envs: {}, user: 'orders_test'},
        ]};
    const services = [service('shop', 'shell', 'vps2', 'machine'), Object.assign(service('docs', 'files', '', null), {remotes: []})];
    const vm = vm_of(pane, {view: {engines, machines: [{remote: 'vps1', title: 'vps1', online: true}, {remote: 'vps2', title: 'vps2', online: true}], servers: [server]}, state: {remotes: [], services}, place: {page: 'database', server: 'mongodb-1', database: 'orders'}});

    // A forward's state as its pill says it: active green, its machine offline red, set aside
    // grey, starting amber; what stands in its way said beside it when the word does not say it
    const forward = Object.assign({}, server.forwards[0], {from: {remote: 'vps1', port: 41337}});
    const pills = [['ready', false, null], ['to_offline', false, 'vps2 is offline'], ['aside', true, 'vps2 is offline'], ['telling', false, null], ['cannot_listen', false, 'port 27018 is taken on vps2'], ['link_down', false, null]].map(function ([state, off, problem]) {
        const pill = vm.forward_pill(Object.assign({}, forward, {state, off, problem}));
        return `${state}: ${pill.tone} ${pill.text}${(pill.problem === null) ? '' : ` — ${pill.problem}`}`;
    });
    assert.deepStrictEqual(pills, [
        'ready: run active',
        'to_offline: bad vps2 offline',
        'aside: idle set aside',
        'telling: busy starting',
        'cannot_listen: bad cannot listen — port 27018 is taken on vps2',
        'link_down: bad vps2 link down',
    ]);

    // Its numbers in the bar; its machine away, as last read, dim
    assert.deepStrictEqual(vm.open_facts.map(v => `${v.label} ${v.value}: ${v.title}`), ['Size 1 KB: Its data, on vps1', 'Collections 3: As its server says them']);
    Object.assign(server, {online: false, read_at: 0});
    assert.deepStrictEqual(vm.open_facts.map(v => [v.dim, / as read at /.test(v.title)]), [[true, true], [true, true]]);
    Object.assign(server, {online: true, read_at: null});

    // Given to, a row an app with its kind, its machine and how it stands
    assert.deepStrictEqual(vm.given_rows.map(v => `${v.name} · ${v.line} · ${v.codes.join(' and ')} · ${v.word} ${v.tone}`), ['shop · App folder · vps2 · MONGODB_URL · running run']);
    assert.strictEqual(vm.given_foot, '1 app · it finds it at its every start');

    // How an app reaches it: a URL breaks only after its @ and before its /<database>, a path at
    // its slashes
    const rows = Object.fromEntries(vm.reach_rows.map(v => [v.label, v.html]));
    assert.strictEqual(rows['From a container'], '<code><span class="db-nw">mongodb://orders:••••••••@</span><wbr><span class="db-nw">serviceman-db-mongodb-1:27017</span><wbr><span class="db-nw">/orders</span></code>');
    assert.strictEqual(rows['From vps1 itself'], '<code><span class="db-nw">mongodb://orders:••••••••@</span><wbr><span class="db-nw">127.0.0.1:41337</span><wbr><span class="db-nw">/orders</span></code>');
    assert.deepStrictEqual([rows['Its user'], rows['Its data']], ['<code>orders</code> · on this database alone', '<code>serviceman-db-mongodb-1</code> volume, at <code><wbr>/data<wbr>/db</code>']);

    // Remove, a strip each: the database with its user, then its server with every database in it
    function removes() {
        return vm.removes.map(v => `${v.title}. ${v.said}`);
    }
    assert.deepStrictEqual(removes(), [
        'Remove orders. Its data, 1 KB, and its user go for good; shop finds no database at its next start. Its server, mongodb-1, stays, and orders_test in it.',
        'Remove mongodb-1, its server. Its container on vps1 stops, and every database in it goes for good: orders and orders_test; shop finds no database at its next start.',
    ]);
    assert.deepStrictEqual(vm.removes.map(v => v.rows.map(vv => `${vv.label}: ${vv.code}${vv.text}`)), [
        ['Its data: 1 KB, goes for good', 'Its user: orders goes, and its password with it', 'Apps given it: shop: no database at the next start', 'What stays: mongodb-1, its server, with orders_test'],
        ['Its container: serviceman-db-mongodb-1 stops and goes', 'Its data: serviceman-db-mongodb-1 volume, 3 KB, goes for good', 'Its databases: orders, orders_test', 'Apps given it: shop: no database at the next start'],
    ]);

    // Beside many, the strip counts them, and what is asked names each one; made by hand in the
    // server, it has no user serviceman knows; the last one leaves its server empty
    const [orders, orders_test] = server.databases;
    server.databases = [Object.assign({}, orders, {apps: [], user: null})];
    assert.deepStrictEqual(removes(), [
        'Remove orders. Its data, 1 KB, goes for good. Its server, mongodb-1, stays, empty.',
        'Remove mongodb-1, its server. Its container on vps1 stops, and orders goes with it for good.',
    ]);
    assert.deepStrictEqual(vm.removes[0].rows.map(v => `${v.label}: ${v.text}`), ['Its data: 1 KB, goes for good', 'Apps given it: none', 'What stays: mongodb-1, its server, empty']);
    server.databases = ['orders', 'a', 'b', 'c', 'd', 'e'].map(v => Object.assign({}, orders, {name: v, apps: []}));
    assert.deepStrictEqual(removes(), [
        'Remove orders. Its data, 1 KB, and its user go for good. Its server, mongodb-1, stays, and a, b, c and 2 more in it.',
        'Remove mongodb-1, its server. Its container on vps1 stops, and every database in it goes for good: orders, a, b and 3 more.',
    ]);
    assert.strictEqual(vm.removes[1].rows[2].text, 'orders, a, b, c, d, e');
    server.databases = [orders, orders_test];

    // Browse: its data, read and changed as its own user, a MongoDB's, once it is up and its machine
    // here
    const emitted = [];
    vm.$emit = function (name, value) {
        emitted.push([name, value]);
    };
    assert.deepStrictEqual([vm.browse_shown, vm.browse_why, vm.browse_title], [true, '', 'Its collections and documents, as its own user']);
    vm.browse_open();
    assert.deepStrictEqual(emitted, [['place', {page: 'browse', server: 'mongodb-1', database: 'orders', collection: ''}]]);

    // Its machine away, its databases not read: Remove waits for it, the apps find it again when
    // it is back
    server.online = false;
    assert.strictEqual(vm.browse_why, 'vps1 is offline: its data is read when it is back');
    assert.strictEqual(vm.given_foot, '1 app · it finds the database again when vps1 is back');
    server.databases = [];
    assert.deepStrictEqual(removes(), ['Remove mongodb-1. Once vps1 is back, its container stops and its data goes for good.']);
    server.databases = [orders, orders_test];
    server.online = true;

    // A CouchDB: its admin with its secret, and the apps whose store it is, finding it at /_couch;
    // no Browse yet
    Object.assign(server, {engine: 'couchdb', version: '3', stores: ['docs', 'shop']});
    assert.strictEqual(vm.browse_shown, false);
    server.databases[0].envs = {shop: 'COUCHDB_URL'};
    assert.deepStrictEqual(vm.given_rows.map(v => `${v.name}: ${v.codes.join(' and ')}${v.after}`), ['shop: COUCHDB_URL and COUCHDB_SECRET', 'docs: /_couch a store for each user']);
    assert.strictEqual(vm.given_foot, '2 apps · every user its wall signs in has a database of their own');
    assert.strictEqual(vm.reach_rows[0].html, '<code>COUCHDB_URL</code> and <code>COUCHDB_SECRET</code> · the secret signs a user\'s name');
    assert.deepStrictEqual(removes(), ['Remove mongodb-1, its server. Its container on vps1 stops, and every user\'s database goes for good; shop and docs find no store at their next start.'], 'its one row is its admin, which goes with it alone');

    // Coming up: the step said now turning, those before it done
    Object.assign(server, {engine: 'postgresql', version: '17', sample: 'sakila', phase: 'starting', said: 'fetching Sakila'});
    assert.deepStrictEqual(vm.up_steps.map(v => `${v.state} ${v.text}`), ['done pulling its image', 'done making its container', 'done waiting for PostgreSQL to answer', 'now fetching Sakila', 'next loading Sakila']);
    // A PostgreSQL's and a MySQL's tables are browsed too, once the server is up
    assert.deepStrictEqual([vm.browse_shown, vm.browse_why, vm.browse_title], [true, 'mongodb-1 is not up: its data is read once it is', 'Its tables and rows, as its own user']);
    Object.assign(server, {engine: 'mysql', version: '8.4', phase: 'up'});
    assert.deepStrictEqual([vm.browse_shown, vm.browse_why], [true, '']);

    // An empty server: how many databases it has in the bar, Remove its container alone; its own
    // page once there are some says they go with it
    Object.assign(server, {engine: 'mongodb', version: '8.0', sample: '', phase: 'up', said: '', databases: []});
    vm.place = {page: 'database', server: 'mongodb-1', database: ''};
    assert.strictEqual(vm.server_only, true);
    assert.deepStrictEqual(vm.open_facts.map(v => `${v.label} ${v.value}`), ['Databases 0']);
    assert.deepStrictEqual(removes(), ['Remove mongodb-1. Removes its container and its volume on vps1.']);
    server.databases = [Object.assign({}, orders, {apps: []}), orders_test];
    assert.strictEqual(vm.server_only, true);
    assert.deepStrictEqual(vm.open_facts.map(v => `${v.label} ${v.value}`), ['Databases 2']);
    assert.deepStrictEqual(removes(), ['Remove mongodb-1. Its container on vps1 stops, and every database in it goes for good: orders and orders_test.']);
});

// /databases/<server>/<database>/give, a link kept or a reload: the page of the apps to give it to,
// or why there is none
test('the apps to give a database to are shown once it can be given, and why not until then', async function (t) {
    const server = {name: 'postgresql-1', engine: 'postgresql', version: '17', remote: 'vps1', title: 'vps1', online: true, phase: 'up', port: 5432, forwards: [], databases: [{name: 'shop', bytes: 1, tables: 1, apps: [], envs: {}, user: 'shop'}, {name: 'theirs', bytes: 1, tables: 1, apps: [], envs: {}, user: null}]};
    const page = await pane_live(t, {page: 'database', server: 'postgresql-1', database: 'shop'}, [server]);
    function said() {
        return {known: page.vm.give_known, lost: page.vm.give_lost, trouble: page.vm.give_trouble};
    }
    assert.deepStrictEqual(said(), {known: true, lost: false, trouble: ''});

    // Not read yet: nothing is said of it; not readable: why
    page.vm.view = null;
    assert.strictEqual(page.vm.give_known, false);
    page.vm.load_error = 'the databases could not be read: 500';
    assert.deepStrictEqual(said(), {known: true, lost: false, trouble: 'the databases could not be read: 500'});
    await page.vm.read();
    assert.deepStrictEqual(said(), {known: true, lost: false, trouble: ''});

    page.props.place = {page: 'database', server: 'postgresql-1', database: 'theirs'};
    await nextTick();
    assert.deepStrictEqual(said(), {known: true, lost: true, trouble: 'No app can be given it. It was made outside serviceman: serviceman has no user of its own for it.'});
    page.props.place = {page: 'database', server: 'postgresql-1', database: 'gone'};
    await nextTick();
    assert.deepStrictEqual(said(), {known: true, lost: true, trouble: 'There is no gone in postgresql-1 now.'});

    // Lost with words of its own is nothing to give and nothing wrong; not lost, a fault (under_room)
    for (const [change, lost, trouble] of [[{phase: 'starting'}, true, 'Its databases show once it is up'], [{phase: 'failed'}, false, 'Nothing to give yet. It did not come up: Bring it up again once what it says is fixed.'], [{online: false}, false, 'vps1 is offline: its databases show once it is back.']]) {
        page.vm.view = Object.assign({}, page.vm.view, {servers: [Object.assign({}, server, {databases: []}, change)]});
        assert.deepStrictEqual(said(), {known: true, lost, trouble});
    }
    page.vm.view = Object.assign({}, page.vm.view, {servers: []});
    assert.deepStrictEqual(said(), {known: true, lost: true, trouble: 'There is no gone in postgresql-1 now.'});
});

// Left the page of the apps to give it to, a database's stood at its top again: the address names the
// same database once more, and only another one begins at its top
test('a database named again stays where it is scrolled, another one begins at its top', async function (t) {
    const databases = ['shop', 'other'].map(v => ({name: v, bytes: 1, tables: 1, apps: [], envs: {}, user: v}));
    const page = await pane_live(t, {page: 'database', server: 'mysql-1', database: 'shop'}, [{name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1', title: 'vps1', online: true, phase: 'up', port: 3306, forwards: [], databases}]);
    page.vm.$el.scrollTop = 200;
    page.vm.note = 'given to shop';
    page.props.place = {page: 'database', server: 'mysql-1', database: 'shop'};
    await nextTick();
    await nextTick();
    assert.deepStrictEqual([page.vm.$el.scrollTop, page.vm.note], [200, 'given to shop']);
    page.props.place = {page: 'database', server: 'mysql-1', database: 'other'};
    await nextTick();
    await nextTick();
    assert.deepStrictEqual([page.vm.$el.scrollTop, page.vm.note], [0, '']);
});

// Asked at the page's foot, no window over it. The name of what goes, typed whole, is what lets it
// go: the database's own, or its server's; refused, it says why where it was asked, with what was
// typed kept
test('Remove asks for the name of what goes where it stands: the database\'s, or its server\'s', async function (t) {
    const server = {name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1', title: 'vps1', online: true, phase: 'up', port: 3306, forwards: [], databases: [{name: 'shop', bytes: 1, tables: 1, apps: [], envs: {}, user: 'shop'}]};
    const removed = [];
    let refusal = 'vps1 did not answer';
    const page = await pane_live(t, {page: 'database', server: 'mysql-1', database: 'shop'}, [server], function (url) {
        removed.push(url);
        return (refusal === '') ? answer_make(200, {}) : answer_make(409, {error: refusal});
    });
    for (const [what, name, others, url, said] of [
        ['database', 'shop', ['sho', 'mysql-1', ''], '/api/v1/databases/mysql-1/databases/shop', 'shop is removed from mysql-1.'],
        ['server', 'mysql-1', ['mysql', 'shop', ''], '/api/v1/databases/mysql-1', 'mysql-1 is removed.'],
    ]) {
        page.vm.click_remove(what);
        for (const other of others) {
            page.vm.removing.typed = other;
            await page.vm.click_remove_yes();
        }
        assert.deepStrictEqual(removed, [], 'half its name, and the name of the other');
        await page.vm.click_remove_no();
        assert.strictEqual(page.vm.removing, null);

        page.vm.click_remove(what);
        assert.deepStrictEqual(page.vm.removing, {what, typed: '', busy: false, error: ''}, 'asked anew, nothing left typed');
        page.vm.removing.typed = name;
        refusal = 'vps1 did not answer';
        await page.vm.click_remove_yes();
        assert.deepStrictEqual(page.vm.removing, {what, typed: name, busy: false, error: 'vps1 did not answer'});
        refusal = '';
        page.emitted.length = 0;
        await page.vm.click_remove_yes();
        assert.deepStrictEqual(removed.splice(0), [url, url]);
        assert.deepStrictEqual(page.emitted, [['changed'], ['place', null]], 'out to the list, which says so');
        assert.strictEqual(page.vm.note, said);
        page.vm.removing = null;
    }
});

// The pane alive on a database's page, the databases answered with these servers, and a removal
// by `remove`
async function pane_live(t, place, servers, remove)
{
    const pane = (await import('../src/main/public/databases_pane.js')).default;
    globalThis.fetch = async function (url, options) {
        return (options.method === 'DELETE') ? remove(url) : answer_make(200, {engines: [], machines: [], servers});
    };
    const page = component_live(pane, {place, state: {services: []}});
    t.after(function () {
        page.close();
        delete globalThis.fetch;
    });
    await page.vm.read();
    return page;
}

function answer_make(status, body)
{
    return {ok: (status < 300), status, json: async () => body};
}

// An app as the status says it: a program on a machine, a container, a page, an address running
function service(name, type, machine, runs_in)
{
    return {name, type, remotes: [machine], runs_in, app_folder: (type === 'shell') && (name === 'shop') ? '/home/user/shop' : null, socket: null, doing: null, phase: 'running', policy: {start: 'on_demand'}};
}

// The pane as the page would have it: its data, its methods bound to it, and its computed parts
// read live, as Vue reads them
function vm_of(pane, fields)
{
    const vm = Object.assign(pane.data(), fields);
    for (const [key, method] of Object.entries(pane.methods)) {
        vm[key] = method.bind(vm);
    }
    for (const [key, computed] of Object.entries(pane.computed)) {
        Object.defineProperty(vm, key, {get: () => computed.call(vm)});
    }
    return vm;
}
