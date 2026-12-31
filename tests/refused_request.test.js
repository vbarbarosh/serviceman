const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const fs = require('fs');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');
const MODULES = path.join(ROOT, 'modules');
// xterm.js draws in a browser: here no terminal is ever opened, only what stands in its place
const NO_XTERM = 'data:text/javascript,export const Terminal = null; export const FitAddon = null;';

// The page's imports as its server gives them: a module's files by its name, and the page's own
// files from a module's '../../'
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if ((specifier === 'xterm') || (specifier === 'xterm-addon-fit')) {
            return {url: NO_XTERM, shortCircuit: true};
        }
        const parent = (context.parentURL === undefined) ? '' : url.fileURLToPath(context.parentURL);
        if (specifier.startsWith('../../') && parent.startsWith(MODULES + path.sep)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        const slash = specifier.indexOf('/');
        if ((slash > 0) && fs.existsSync(path.join(MODULES, specifier.slice(0, slash), 'ui'))) {
            return next(url.pathToFileURL(path.join(MODULES, specifier.slice(0, slash), 'ui', specifier.slice(slash + 1))).href, context);
        }
        return next(specifier, context);
    },
});

// What a page reads of its browser before it is drawn
globalThis.window = {addEventListener: function () {}, removeEventListener: function () {}};
globalThis.location = {protocol: 'http:', hostname: 'serviceman.localhost', host: 'serviceman.localhost:3001'};

const WHY = 'the disk of the state folder is full';
// What a browser throws where no answer comes
const GONE = new TypeError('Failed to fetch');
const STATE = {remotes: [], services: [], now: Date.now(), apps: {http_said: true}};
const CONFIG = {services: [{name: 'notes', image: 'notes:1'}], remotes: [{name: 'vps1', token: 'the token of vps1'}]};

// Each page whose list serviceman gives: what it asks, what it says when it is refused, and what
// it says of a list that is empty, which it never says of one it could not read; at: the address
// of a thing on it, under the page's own, where things on it have pages
const LISTS = [
    {file: 'secrets_form', url: '/api/v1/secrets', says: 'The secrets could not be read', none: 'No secrets yet', at: ['smtp'], answer: {global: [], services: [], env: []}},
    {file: 'tokens_form', url: '/api/v1/tokens', says: 'The tokens could not be read', none: 'No tokens yet', at: ['a1b2'], answer: {tokens: [], revoked: [], remotes: [], services: [], socket: null, port: 3001, owner_token_file: null}},
    {file: 'volumes_pane', url: '/api/v1/volumes', says: 'The folders kept could not be read', none: 'Nothing is kept yet', at: ['folders', 'notes'], answer: {volumes: []}, props: {state: STATE, remote: null}},
    {file: 'databases_pane', url: '/api/v1/databases', says: 'The databases could not be read', none: 'No databases yet', answer: {servers: [], engines: []}, props: {state: STATE, place: null}},
    {file: 'remote_databases', url: '/api/v1/databases', says: 'Its databases could not be read', none: 'No database here yet', answer: {servers: [], engines: []}, props: {view: {name: 'vps1', phase: 'online'}}},
    {file: 'shared_folders_pane', url: '/api/v1/shared-folders', says: 'The shared folders could not be read', none: 'Shared folders need a home first', at: ['photos'], answer: {home: null, folders: [], machines: []}, props: {state: STATE}},
    {file: 'tailscale_pane', url: '/api/v1/tailscale', says: 'Tailscale could not be read', none: 'No tailscale here', at: ['1'], answer: {here: false, login_link: null, calls: [], state: 'NoState', error: null, addresses: [], magic_dns: null, version: null, proxy: null, name: null, apps_dns: null, certificate: {wanted: false, held: false}}, props: {state: STATE}},
];

test('a request that was refused, or got no answer, is said in words a person can act on', async function (t) {
    const control_call = await public_of('control_call');
    const cases = [
        [refusal(400, {error: 'no machine named vps9'}), 'GET', 'no machine named vps9'],
        [refusal(500, {}), 'GET', 'serviceman answered 500'],
        [proxy_page(502), 'GET', 'serviceman answered 502'],
        [proxy_page(200), 'GET', 'what answered is not serviceman'],
        [GONE, 'GET', 'serviceman is not answering'],
        [GONE, 'PUT', 'the answer never came back'],
    ];
    for (const [answer, method, said] of cases) {
        fetch_as(t, () => answer);
        await assert.rejects(control_call('/api/v1/secrets', method), {message: said});
    }
    fetch_as(t, () => refusal(200, {volumes: []}));
    assert.deepStrictEqual(await control_call('/api/v1/volumes', 'GET'), {volumes: []});
});

for (const item of LISTS) {
    // The page keeps its head and its buttons, and in the list's place says why, never that there
    // is nothing; asked again, it has the list
    test(`${item.file}: a list that was refused says why, and is asked for again`, async function (t) {
        let refused = true;
        fetch_as(t, v => (refused ? refusal(500, {error: WHY}) : refusal(200, v.startsWith(item.url) ? item.answer : {})));
        const page = component_live(await public_of(item.file), item.props || {});
        t.after(page.close);
        await settled();
        const drawn = await page_drawn(item, page);
        assert.ok(drawn.includes(`${item.says}: ${WHY}`), `it says why: ${text_of(drawn)}`);
        assert.ok(drawn.includes('Try again'), 'and offers to ask again');
        assert.ok(drawn.includes(item.none) === false, 'nothing is said to be empty');
        assert.ok(drawn.includes('reading…') === false, 'nor still on its way');
        refused = false;
        await (page.vm.load || page.vm.read || page.vm.refresh)();
        const again = await page_drawn(item, page);
        assert.ok(again.includes(item.none), `the list is there: ${text_of(again)}`);
        assert.ok(again.includes(WHY) === false);
    });

    test(`${item.file}: a list on its way is said to be read, not to be empty`, async function (t) {
        fetch_as(t, () => new Promise(function () {}));
        const page = component_live(await public_of(item.file), item.props || {});
        t.after(page.close);
        await settled();
        const drawn = await page_drawn(item, page);
        assert.ok(drawn.includes('reading…'), text_of(drawn));
        assert.ok(drawn.includes(item.none) === false);
    });
}

// Reloaded, or come to by a link: "reading…" there would stand for ever
test('the page of a thing on a list that could not be read says why, once it is known', async function (t) {
    const page_under = await public_of('page_under');
    for (const item of LISTS.filter(v => (v.at !== undefined))) {
        page_under.back_to(item.at);
        const {promise, resolve} = Promise.withResolvers();
        fetch_as(t, () => promise);
        const page = component_live(await public_of(item.file), item.props || {});
        t.after(page.close);
        await settled();
        await page_drawn(item, page);
        assert.strictEqual(page_under.trouble, '', `${item.file}: it is on its way`);
        resolve(refusal(500, {error: WHY}));
        await settled();
        await page_drawn(item, page);
        assert.strictEqual(page_under.trouble, `${item.says}: ${WHY}`, item.file);
        page_under.back_to([]);
        page_under.trouble = '';
    }
});

// Opened by its address, the form of a new token offers the machines and the apps the list came
// with: without them there is nothing to fill in
test('New token and New shared folder say why they cannot be shown', async function (t) {
    const page_under = await public_of('page_under');
    for (const item of LISTS.filter(v => ['tokens_form', 'shared_folders_pane'].includes(v.file))) {
        page_under.back_to([]);
        page_under.back_to(['new']);
        fetch_as(t, () => refusal(500, {error: WHY}));
        const page = component_live(await public_of(item.file), item.props || {});
        t.after(page.close);
        await settled();
        await page_drawn(item, page);
        assert.strictEqual(page_under.trouble, `${item.says}: ${WHY}`, 'in the form\'s place');
        page_under.trouble = '';
    }
    page_under.back_to([]);
});

test('an entry of the config: found, gone from it, and the config refused', async function (t) {
    const config_entry = await public_of('config_entry');
    fetch_as(t, () => refusal(200, {text: JSON.stringify(CONFIG), hash: 'a1', path: '/data/serviceman.json'}));
    const found = await config_entry('services', 'notes');
    assert.deepStrictEqual([found.entry, found.config], [CONFIG.services[0], CONFIG]);
    await assert.rejects(config_entry('remotes', 'vps9'), {message: 'vps9 is not in the config any more'});
    fetch_as(t, () => refusal(200, {text: '{}', hash: 'a2', path: '/data/serviceman.json'}));
    await assert.rejects(config_entry('services', 'notes'), {message: 'notes is not in the config any more'}, 'a config with no services at all');
    fetch_as(t, () => refusal(400, {error: 'serviceman runs without a config file'}));
    await assert.rejects(config_entry('services', 'notes'), {message: 'serviceman runs without a config file'});
});

// Said "the answer never came back" of any refusal, whatever serviceman had said
test('mounts, forwards and door names not written say what serviceman refused', async function (t) {
    const writes = [
        await public_of('mounts_write'),
        await public_of('forwards_write'),
        (await public_of('door_rules_write')).bind(null, 'vps1'),
    ];
    for (const write of writes) {
        const asked = fetch_as(t, () => refusal(500, {error: WHY}));
        assert.deepStrictEqual([await write(function () {}), asked.length], [WHY, 1], 'the config was not read, so nothing is written');
        fetch_as(t, (_, options) => ((options.method === 'GET') ? refusal(200, {text: JSON.stringify(CONFIG)}) : refusal(409, {error: 'the config changed on disk'})));
        assert.strictEqual(await write(function () {}), 'the config changed on disk');
        fetch_as(t, (_, options) => ((options.method === 'GET') ? refusal(200, {text: JSON.stringify(CONFIG)}) : GONE));
        assert.strictEqual(await write(function () {}), 'the answer never came back');
        fetch_as(t, (_, options) => ((options.method === 'GET') ? refusal(200, {text: JSON.stringify(CONFIG)}) : refusal(200, {})));
        assert.strictEqual(await write(function () {}), null);
    }
});

test('a service asked to start, stop or update says why it was not', async function (t) {
    const service_act = await public_of('service_act');
    const asked = fetch_as(t, () => refusal(404, {error: 'no service named notes'}));
    assert.strictEqual(await service_act('notes', 'start'), 'Start: no service named notes');
    assert.strictEqual(await service_act('notes', 'pull'), 'Pull the image again: no service named notes');
    assert.deepStrictEqual(asked, ['POST /api/v1/services/notes/start', 'POST /api/v1/services/notes/pull']);
    fetch_as(t, () => GONE);
    assert.strictEqual(await service_act('notes', 'stop'), 'Stop: the answer never came back');
    fetch_as(t, () => refusal(200, {}));
    assert.strictEqual(await service_act('notes', 'restart'), '');
});

// With the databases not read, the tab said of each one an app is given that it is gone, and
// that the app's next start stops with that
test('an app\'s databases are not said to be gone when the databases could not be read', async function (t) {
    const app = {name: 'shop', type: 'shell', app_folder: '/home/user/apps/shop', auth: null, remotes: ['vps1'], databases: [{server: 'postgresql-1', database: 'shop', env: 'DATABASE_URL'}], folders: [], store: null};
    fetch_as(t, () => refusal(500, {error: WHY}));
    globalThis.localStorage = {getItem: () => null, setItem: function () {}};
    t.after(() => delete globalThis.localStorage);
    const tab = component_live(await public_of('app_data_tab'), {app, host: 'shop.localhost'});
    t.after(tab.close);
    await settled();
    assert.strictEqual(tab.vm.pick_problem(tab.vm.picks[0]), '');
    assert.strictEqual(tab.vm.servers_trouble, `The databases could not be read: ${WHY}`);
    assert.strictEqual(tab.vm.pick_title, tab.vm.servers_trouble, 'why there is none to pick');
    fetch_as(t, () => refusal(200, {servers: [], engines: []}));
    await tab.vm.servers_read();
    assert.strictEqual(tab.vm.servers_trouble, '');
    assert.match(tab.vm.pick_problem(tab.vm.picks[0]), /^postgresql-1 has no shop now/);
});

// An install going on is asked for as Updates opens: not known, it is asked for again, and the
// page does not look as if none were
test('Updates says that it does not know how an install stands, and asks again', async function (t) {
    t.mock.timers.enable({apis: ['setTimeout']});
    let refused = true;
    fetch_as(t, () => (refused ? refusal(500, {error: WHY}) : refusal(200, {batch: null})));
    const page = component_live(await public_of('updates_page'), {state: STATE, answering: true});
    t.after(page.close);
    await settled();
    assert.deepStrictEqual([page.vm.known, page.vm.unread], [false, `Whether an install is going on could not be read: ${WHY}`]);
    refused = false;
    t.mock.timers.tick(5000);
    await settled();
    assert.deepStrictEqual([page.vm.known, page.vm.unread], [true, '']);
});

// Check now went by without a word when it was refused: the page stood as if all were checked
test('Problems says why Check now was not done', async function (t) {
    const asked = fetch_as(t, () => refusal(500, {error: WHY}));
    const page = component_live(await public_of('health_pane'), {state: Object.assign({health: {checked_at: null, checking: false, problems: []}}, STATE)});
    t.after(page.close);
    await page.vm.check_now();
    assert.deepStrictEqual([asked, page.vm.refused, page.vm.checking], [['POST /api/v1/health/check'], `Check now: ${WHY}`, false]);
    fetch_as(t, () => refusal(200, {}));
    await page.vm.check_now();
    assert.strictEqual(page.vm.refused, '');
});

// The line that installs an agent shows dots in place of the token it could not read
test('an agent\'s install line says why its token is not in it', async function (t) {
    fetch_as(t, () => refusal(500, {error: WHY}));
    const page = component_live(await public_of('remote_install'), {view: {name: 'vps1', phase: 'offline', machine: null}, control: {port: 3001}, tailnet: null});
    t.after(page.close);
    await settled();
    assert.deepStrictEqual([page.vm.token, page.vm.token_trouble], [null, `Its token could not be read: ${WHY}`]);
    fetch_as(t, () => refusal(200, {text: JSON.stringify(CONFIG), hash: 'a1', path: '/data/serviceman.json'}));
    await page.vm.token_read();
    assert.deepStrictEqual([page.vm.token, page.vm.token_trouble], [CONFIG.remotes[0].token, '']);
});

// Its card said nothing of secrets where it could not read them, as if the service had none; read
// later, they come into the copy an open card edits too
test('a service\'s Settings say that its secrets could not be read', async function (t) {
    const original = {name: 'notes', type: 'shell', command: 'node server.js', publish: {hosts: ['notes.localhost'], port: 8080}};
    fetch_as(t, v => (v.startsWith('/api/v1/secrets') ? refusal(500, {error: WHY}) : refusal(200, {})));
    const page = component_live(await public_of('service_form'), {original, remotes: [], names: ['notes'], walls: [], tied: [], forward_labels: [], start: '', port: 3000, redir: null, stands: '', source: null, remote: null});
    t.after(page.close);
    await settled();
    assert.strictEqual(page.vm.secrets_trouble, `The secrets could not be read: ${WHY}`);
    page.vm.section_open('keep');
    fetch_as(t, () => refusal(200, {global: [{name: 'smtp'}], services: [{service: 'notes', name: 'credentials', length: 12}, {service: 'shop', name: 'other', length: 3}], env: []}));
    await page.vm.secrets_read();
    assert.deepStrictEqual([page.vm.secrets_trouble, page.vm.library], ['', ['smtp']]);
    assert.deepStrictEqual(page.vm.model.secrets.map(v => v.name), ['credentials']);
    assert.deepStrictEqual(page.vm.m.secrets.map(v => v.name), ['credentials'], 'in the open card too');
    page.vm.section_cancel();
    assert.deepStrictEqual(page.vm.m.secrets.map(v => v.name), ['credentials'], 'and once it is cancelled');
});

// The buttons went grey and came back, with no word of why: it stood in the foot of a card, and
// no card is open
test('a service that could not be removed says why under Remove, and asks anew', async function (t) {
    const original = {name: 'notes', type: 'shell', command: 'node server.js', publish: {hosts: ['notes.localhost'], port: 8080}};
    const item = {file: 'service_form', props: {original, remotes: [], names: ['notes'], walls: [], tied: [], forward_labels: [], start: '', port: 3000, redir: null, stands: '', source: null, remote: null}};
    let refused = true;
    fetch_as(t, v => ((refused && (v === '/api/v1/services/notes')) ? refusal(500, {error: WHY}) : refusal(200, {global: [], services: [], env: []})));
    const page = component_live(await public_of(item.file), item.props);
    t.after(page.close);
    await settled();
    page.vm.removing = true;
    await page.vm.remove();
    const drawn = await page_drawn(item, page);
    assert.ok(drawn.includes(WHY), text_of(drawn.slice(drawn.indexOf('svc-remove'))));
    assert.deepStrictEqual([page.vm.busy, page.vm.removing, page.emitted], [false, false, []]);

    // Pressed again, the old words are gone before the new answer is there
    refused = false;
    const removed = page.vm.remove();
    assert.strictEqual((await page_drawn(item, page)).includes(WHY), false);
    await removed;
    assert.deepStrictEqual(page.emitted, [['saved', null]]);
});

// It said "opening…" for ever, or that there were no terminals, with why in the row of tabs until
// the list was read again
test('a machine\'s Shell says why its terminals, or the one picked, could not be had', async function (t) {
    const item = {file: 'remote_shell', props: {view: {name: 'vps1'}, theme: 'dark'}};
    const terminals = [{name: '1', created_at: 1, attached: 0}];
    const refused = {list: true, join: true};
    fetch_as(t, function (address) {
        if (address.endsWith('/join')) {
            return refused.join ? refusal(502, {error: WHY}) : refusal(200, {url: '/api/v1/terminals/stream-1'});
        }
        return refused.list ? GONE : refusal(200, {items: terminals});
    });
    const page = component_live(await public_of(item.file), item.props);
    t.after(page.close);
    await settled();
    const unread = await page_drawn(item, page);
    assert.ok(unread.includes('The terminals could not be read: the answer never came back'), text_of(unread));
    assert.ok(unread.includes('Try again') && (unread.includes('opening…') === false));

    refused.list = false;
    page.vm.again();
    await settled();
    const unjoined = await page_drawn(item, page);
    assert.ok(unjoined.includes(`The terminal could not be opened: ${WHY}`), text_of(unjoined));
    assert.ok(unjoined.includes('No terminals on') === false, 'there is one');
    await page.vm.terminals_load();
    assert.strictEqual(page.vm.trouble, `The terminal could not be opened: ${WHY}`, 'the list read again does not take it back');

    refused.join = false;
    page.vm.again();
    await settled();
    assert.deepStrictEqual([page.vm.url, page.vm.trouble], ['/api/v1/terminals/stream-1', '']);
});

test('a machine with no terminals says so, and only then', async function (t) {
    const item = {file: 'remote_shell', props: {view: {name: 'vps1'}, theme: 'dark'}};
    for (const [answer, said, not] of [[new Promise(function () {}), 'opening…', 'No terminals on'], [refusal(200, {items: []}), 'No terminals on vps1: + opens one', 'opening…']]) {
        fetch_as(t, () => answer);
        const page = component_live(await public_of(item.file), item.props);
        t.after(page.close);
        await settled();
        const drawn = await page_drawn(item, page);
        assert.ok(drawn.includes(said) && (drawn.includes(not) === false), text_of(drawn));
    }
});

test('a program\'s Shell says why it could not be opened, and opens when asked again', async function (t) {
    const props = {view: {name: 'notes', title: 'Notes', instances: [], remotes: ['vps1'], folder: '/srv/notes'}, remotes: [{name: 'vps1', phase: 'online'}], theme: 'dark'};
    let refused = true;
    fetch_as(t, () => (refused ? refusal(502, {error: WHY}) : refusal(200, {url: '/api/v1/terminals/stream-2'})));
    const page = component_live(await public_of('program_shell'), props);
    t.after(page.close);
    await settled();
    const drawn = await page_drawn({file: 'program_shell', props}, page);
    assert.ok(drawn.includes(`The shell could not be opened: ${WHY}`), text_of(drawn));
    assert.ok(drawn.includes('Try again') && (drawn.includes('opening…') === false));
    refused = false;
    await page.vm.open();
    assert.strictEqual(page.vm.url, '/api/v1/terminals/stream-2');
});

// A module's list stood as an empty band, why it was not read in small red words at its end
test('a module\'s list that was refused says why in its place, and is asked for again', async function (t) {
    const props = {base: '/api/v1/remotes/vps1/processes', module: 'processes', kind: 'processes'};
    const kinds = {modules: [{module: 'processes', kinds: [{kind: 'processes', key: 'pid', find: 'a process', columns: [{key: 'command', label: 'Command'}]}]}]};
    let refused = true;
    fetch_as(t, v => (v.startsWith('/api/v1/modules') ? refusal(200, kinds) : (refused ? refusal(502, {error: WHY}) : refusal(200, {items: [{pid: 1, command: 'init'}]}))));
    const page = component_live(await public_of('items_view'), props);
    t.after(page.close);
    await settled();
    const drawn = await page_drawn({file: 'items_view', props}, page);
    assert.ok(drawn.includes(`The processes could not be read: ${WHY}`), text_of(drawn));
    assert.strictEqual(drawn.split(WHY).length - 1, 1, 'once');
    assert.ok(drawn.includes('Try again'));
    refused = false;
    await page.vm.read();
    const again = await page_drawn({file: 'items_view', props}, page);
    assert.ok(again.includes('init') && (again.includes(WHY) === false), text_of(again));

    // Read once, a refusal takes nothing away: the list stays, and why is said beside Refresh
    refused = true;
    await page.vm.read();
    const kept = await page_drawn({file: 'items_view', props}, page);
    assert.ok(kept.includes('init') && kept.includes(WHY) && (kept.includes('could not be read') === false), text_of(kept));
});

function refusal(status, body)
{
    return {ok: (status === 200), status, json: async () => body};
}

// A page of a proxy in front of serviceman, in serviceman's place
function proxy_page(status)
{
    return {ok: (status === 200), status, json: () => Promise.reject(new SyntaxError('Unexpected token \'<\''))};
}

// serviceman as `answer` has it for this test: (address, options) => an answer, or the error
// thrown where none comes. Returns what is asked, as it comes: 'GET /api/v1/tokens'
function fetch_as(t, answer)
{
    const out = [];
    const before = globalThis.fetch;
    globalThis.fetch = async function (address, options) {
        const given = Object.assign({method: 'GET'}, options);
        out.push(`${given.method} ${address}`);
        const answered = await answer(address, given);
        if (answered instanceof Error) {
            throw answered;
        }
        return answered;
    };
    t.after(() => (globalThis.fetch = before));
    return out;
}

async function public_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// The page as it is drawn with what the live one holds now
async function page_drawn(item, page)
{
    await nextTick();
    const component = Object.assign({}, await public_of(item.file), {created: undefined, mounted: undefined, data: () => Object.assign({}, page.vm.$data)});
    const html = await renderToString(createSSRApp(component, item.props || {}));
    return html.replace(/<!--.*?-->/gs, '').replace(/&#39;/g, '\'');
}

function text_of(html)
{
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
}

async function settled()
{
    for (let i = 0; i < 5; i++) {
        await new Promise(function (resolve) {
            setImmediate(resolve);
        });
    }
    await nextTick();
}
