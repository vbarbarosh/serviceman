const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

const STATE = {
    services: [
        {name: 'notes', title: 'Notes', type: 'shell', phase: 'running', doing: null, policy: {start: 'always'}, remotes: ['laptop'], instances: [], publish: {hosts: ['notes.localhost']}},
        {name: 'my_shop', title: '', type: 'shell', phase: 'stopped', doing: null, policy: {start: 'on_demand'}, remotes: ['vps1'], instances: [], publish: {hosts: ['shop.example.com']}},
    ],
    remotes: [
        {name: 'laptop', title: '', phase: 'online', tags: [], latency_ms: null},
        {name: 'vps1', title: 'Falkenstein', phase: 'online', tags: [], latency_ms: null},
        {name: 'server', title: '', phase: 'offline', tags: [], latency_ms: null},
    ],
    boards: [
        {name: 'apps', machines: ['laptop', 'vps1'], apps: ['notes', 'my_shop'], port: 3000},
        {name: 'family', machines: [], apps: [], port: 4461},
    ],
    app_ports: {notes: {port: 3401, error: null}, my_shop: {port: 3402, error: null}},
    tailnet: {name: 'serviceman.tail1234.ts.net'},
};
const REMOTE_TABS = [{key: 'logs', label: 'Logs'}, {key: 'firewall', label: 'Firewall', online: true}, {key: 'install', label: 'Install', online: false}, {key: 'shell', label: 'Shell', online: true}];
const SERVICE_TABS = [{key: 'overview', label: 'Overview'}, {key: 'logs', label: 'Logs'}, {key: 'settings', label: 'Settings'}, {key: 'data', label: 'Data'}, {key: 'shell', label: 'Shell'}];
const SERVERS = [{name: 'main', engine: 'postgresql', remote: 'vps1', databases: [{name: 'orders'}, {name: 'chinook'}]}];
const ENGINES = [{value: 'postgresql', label: 'PostgreSQL'}];

// A board is found by what is typed in a browser to open it or an app on it, by an app, by a
// remote, or by the word alone, and says where it is published; its hit opens the board's page
test('the search: a board by its address, an app on it, a remote or the word', async function () {
    const apps = 'board: apps | apps.localhost:3000 · on laptop, Falkenstein';
    const family = 'board: family | family.localhost:4461 · draft';
    const shop = 'address: my-shop.localhost:3000 | → my_shop, apps';
    assert.deepStrictEqual(await found('apps.localhost:3000'), [apps]);
    assert.deepStrictEqual(await found('my-shop.localhost:3000'), [shop, apps], 'what is named so first');
    assert.deepStrictEqual(await found('4461'), [family]);
    assert.deepStrictEqual((await found('board')).filter(v => v.startsWith('board:')), [apps, family]);
    assert.deepStrictEqual((await found('vps1')).filter(v => v.startsWith('board:')), [apps]);
    assert.deepStrictEqual(await found('no such thing'), []);
    const palette = await palette_drive({query: 'family'});
    assert.deepStrictEqual(palette.matched[0].target, {kind: 'board', name: 'family'});
});

// Two boards with the same app on them: a hit each, each of its own key, as Vue asks
test('the search: no two hits share a key', async function () {
    const boards = STATE.boards.concat([{name: 'notes-too', machines: ['vps1'], apps: ['notes'], port: 3000}]);
    const palette = await palette_drive({state: Object.assign({}, STATE, {boards})});
    const keys = palette.items.map(v => v.key);
    assert.strictEqual(keys.length, new Set(keys).size);
});

test('the search: words in any order, and what is named so before what is about it', async function () {
    assert.deepStrictEqual((await found('vps1 falken'))[0], 'remote: Falkenstein | online · 1 service');
    assert.strictEqual((await palette_drive({query: 'vps1 falken'})).sections[0].one, 'remote', 'what its tag says');
    assert.deepStrictEqual(await found('falken  VPS1'), await found('vps1 falken'));
    const pages = (await found('logs')).filter(v => v.startsWith('page:'));
    assert.deepStrictEqual(pages.slice(0, 2), ['page: Logs | laptop', 'page: Logs | Falkenstein']);
    assert.deepStrictEqual((await found('notes'))[0], 'service: Notes | notes.localhost · running');
    assert.ok((await found('shop asleep')).includes('service: my_shop | shop.example.com · asleep'), 'in the word the other pages say');
});

// It opened the page of a service named "*"
test('the search: a rule of "*" is by hostname, and opens the rule', async function () {
    const remotes = [{name: 'vps1', title: 'Falkenstein', phase: 'online', tags: [], latency_ms: null, inbound: {'*.apps.example.com': {service: '*'}, 'shop.example.com': {service: 'my_shop'}}}];
    const palette = await palette_drive({state: Object.assign({}, STATE, {boards: [], remotes}), query: 'example.com falkenstein'});
    assert.deepStrictEqual(palette.matched.map(v => [v.text, v.sub, v.target]), [
        ['*.apps.example.com', '→ by hostname, Falkenstein', {kind: 'page', path: '/networking/*.apps.example.com%40vps1'}],
        ['shop.example.com', '→ my_shop, Falkenstein', {kind: 'service', name: 'my_shop'}],
    ]);
});

// Copied out of a browser with whatever is behind it: its host is looked for, and where the port
// is known too, that one comes first
test('the search: an address pasted whole', async function () {
    assert.deepStrictEqual(await found('http://shop.example.com/cart?item=7#top'), ['address: shop.example.com | → my_shop', 'service: my_shop | shop.example.com · asleep']);
    assert.deepStrictEqual((await found('http://notes.localhost:3000/today')).slice(0, 2), ['address: notes.localhost:3000 | → notes, apps', 'board: apps | apps.localhost:3000 · on laptop, Falkenstein']);
    assert.deepStrictEqual((await found('https://user:secret@serviceman.tail1234.ts.net:3402/'))[0], 'address: serviceman.tail1234.ts.net:3402 | → my_shop, tailnet');
    assert.deepStrictEqual(await found('http://nothing.example.com/'), []);
});

test('the search: a database, by its name, its engine or its server', async function () {
    assert.deepStrictEqual(await found('orders'), ['database: orders | PostgreSQL · main on Falkenstein']);
    assert.strictEqual((await found('postgresql main')).length, 2);
    const palette = await palette_drive({query: 'orders'});
    assert.deepStrictEqual(palette.matched[0].target, {kind: 'page', path: '/databases/main/orders'});
});

test('the search: every page, by its name, its remote or what is done on it', async function () {
    assert.deepStrictEqual(await paths('firewall falkenstein'), ['/remotes/vps1/firewall']);
    assert.deepStrictEqual(await paths('firewall server'), [], 'its agent is not linked, so it has no such page');
    assert.deepStrictEqual(await paths('install server'), ['/remotes/server/install']);
    assert.deepStrictEqual(await paths('terminal notes'), ['/services/notes/shell']);
    assert.deepStrictEqual(await paths('overview notes'), ['/services/notes']);
    assert.deepStrictEqual(await paths('new remote'), ['/remotes/new']);
    assert.ok((await paths('remotes')).includes('/remotes'), 'as the config calls them');
    assert.deepStrictEqual(await paths('new token'), ['/tokens/new']);
    assert.deepStrictEqual(await paths('restart'), ['/remotes/updates']);
    assert.ok((await paths('doors')).includes('/networking'));
    assert.ok((await paths('apps')).includes('/services'), 'as the cards there are called too');
    assert.deepStrictEqual(await paths('variables notes'), ['/services/notes/settings', '/services/notes/data']);
    assert.deepStrictEqual(await paths('environment notes'), ['/services/notes/settings']);
});

test('the search: the kinds found, six of each at first, and every word marked', async function () {
    const palette = await palette_drive({query: 'new'});
    assert.deepStrictEqual(palette.chips.map(v => v.value), ['all', 'page']);
    assert.strictEqual(palette.sections[0].hits.length, 6);
    assert.strictEqual(palette.sections[0].more, palette.chips[1].count - 6);
    palette.kind = 'page';
    assert.strictEqual(palette.sections[0].hits.length, palette.chips[1].count);
    assert.strictEqual(palette.sections[0].more, 0);

    // The one picked stays while nothing of it is found, so it can be left
    palette.query = 'orders';
    assert.deepStrictEqual(palette.chips.map(v => [v.value, v.count]), [['all', 1], ['database', 1], ['page', 0]]);

    palette.query = 'token new';
    assert.deepStrictEqual(palette.parts_of('New token'), [{text: 'New', hit: true}, {text: ' ', hit: false}, {text: 'token', hit: true}]);
    palette.query = '';
    assert.deepStrictEqual(palette.parts_of('New token'), [{text: 'New token', hit: false}]);
});

async function palette_drive(given)
{
    const component = (await import(path.join(PUBLIC, 'find_palette.js'))).default;
    const {query, ...props} = given;
    const out = component_drive(component, Object.assign({state: STATE, remote_tabs: REMOTE_TABS, service_tabs: SERVICE_TABS}, props));
    Object.assign(out, {query: query || '', servers: SERVERS, engines: ENGINES});
    return out;
}

// What the search finds, each as its row says it
async function found(query)
{
    const palette = await palette_drive({query});
    return palette.matched.map(v => `${v.kind}: ${v.text} | ${v.sub}`);
}

async function paths(query)
{
    const palette = await palette_drive({query});
    return palette.matched.filter(v => (v.kind === 'page')).map(v => v.target.path);
}
