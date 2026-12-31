const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const NOW = new Date(2026, 10, 20, 12, 0).getTime();
// One linked, one whose agent went, and one only named so far
const REMOTES = [
    remote('laptop', {phase: 'online', agent_built: 1, machine: {can: ['files'], uptime_ms: 1000, load: 0.5, mem: {free: 6e9, total: 8e9}, cpu: {count: 4, model: 'x', share: 0.1}, disk: {free: 6e10, total: 1e11}, disks: []}}),
    remote('server', {left_at: new Date(2026, 10, 20, 10, 20).getTime()}),
    remote('vps2', {title: 'VPS in Helsinki', linked_once: false}),
];

// Named half a minute ago, it was "gone away": red, "not linked since serviceman started", with
// what "it last said", and an update for the agent it never had
test('a machine only named so far opens on the line to run there, and on its Overview once that has run', async function (t) {
    const {page, remote_page} = await page_drive(t);
    page.remote_select_named('vps2');
    assert.strictEqual(page.route_page, '/remotes/vps2/install');
    const fresh = head_of(remote_page, page);
    assert.deepStrictEqual(fresh.state_pill, {tone: 'idle', text: 'not connected yet'});
    assert.strictEqual(fresh.down, null, 'nothing is wrong with it');
    assert.deepStrictEqual([fresh.line_title, fresh.seen_said], ['VPS in Helsinki', 'its agent has not dialled in yet']);
    assert.deepStrictEqual(fresh.tabs_shown.map(v => v.key), ['install', 'services', 'databases', 'logs', 'settings']);
    assert.deepStrictEqual(fresh.tabs_more.map(v => v.key), ['configure']);

    // One that went says since when, as before
    page.remote_select_named('server');
    assert.strictEqual(page.route_page, '/remotes/server');
    const away = head_of(remote_page, page);
    assert.strictEqual(away.state_pill.tone, 'bad');
    assert.match(away.down, /^Not linked since .*10:20/);
    assert.deepStrictEqual(away.tabs_shown.map(v => v.key), ['overview', 'services', 'databases', 'logs', 'settings']);
    assert.deepStrictEqual(away.tabs_more.map(v => v.key), ['configure', 'install']);
    assert.strictEqual(page.tallies.remotes.text, '1 offline', 'the one that went');

    page.remote_select_named('vps2');
    page.state = Object.assign({}, page.state, {remotes: REMOTES.map(v => (v.name === 'vps2') ? Object.assign({}, v, {phase: 'online', linked_once: true, machine: {can: []}}) : v)});
    assert.strictEqual(page.route_page, '/remotes/vps2');
});

test('every list says it is not connected yet, and nothing of it is red', async function () {
    const [remotes_pane, updates_page, home_pane, health_pane, security_pane] = await imported('remotes_pane', 'updates_page', 'home_pane', 'health_pane', 'security_pane');
    const state = {now: NOW, agent_built: 1, remotes: REMOTES, services: [service('notes', 'vps2')], problems: [], databases: [], health: {checked_at: NOW, counts: {}, areas: [{key: 'machines', rows: REMOTES.map(link_row)}]}};

    const list = component_drive(remotes_pane, {state});
    const row = list.cards.find(v => v.name === 'vps2');
    assert.deepStrictEqual([row.pill, row.pill_tone, row.line, row.tone], ['not connected yet', 'idle', 'notes waits for it', '']);
    assert.deepStrictEqual(list.foot.map(v => v.text), ['3 machines', '1 online', '1 offline', '1 not connected yet']);
    list.show = 'offline';
    assert.deepStrictEqual(list.cards.map(v => v.name), ['server']);
    list.show = 'new';
    assert.deepStrictEqual(list.cards.map(v => v.name), ['vps2']);

    const updates = component_drive(updates_page, {state});
    assert.deepStrictEqual(updates.rows.filter(v => v.name === 'vps2').map(v => [v.pill, v.pill_tone, v.line, v.able]), [['not connected yet', 'idle', 'VPS in Helsinki', false]]);
    assert.deepStrictEqual(updates.chips.filter(v => ['offline', 'new'].includes(v.value)).map(v => [v.label, v.count]), [['Offline', 1], ['Not connected yet', 1]]);

    const home = component_drive(home_pane, {state, tallies: {}});
    const cell = home.machine_cells.find(v => v.name === 'vps2');
    assert.deepStrictEqual([cell.line, cell.tone, cell.light], ['not connected yet', '', 'dark']);

    const health = component_drive(health_pane, {state});
    assert.deepStrictEqual(health.tiles.filter(v => v.label === 'Remotes').map(v => [v.well, v.all, v.wrong]), [[1, 3, 'server offline']]);
    health.state = Object.assign({}, state, {health: {checked_at: NOW, counts: {}, areas: [{key: 'machines', rows: REMOTES.filter(v => v.name !== 'server').map(link_row)}]}});
    assert.deepStrictEqual(health.tiles.filter(v => v.label === 'Remotes').map(v => [v.well, v.all, v.note, v.wrong]), [[1, 2, 'vps2 not connected yet', '']]);

    const security = component_drive(security_pane, {state});
    assert.strictEqual(security.line_of({remote: 'vps2', phase: 'offline', checking: false, at: null}, false), 'not connected yet');
});

test('Configure says nothing of it that it never said', async function () {
    const remote_configure = await component_from_page('remote_configure');
    const text = await text_of(remote_configure, {view: REMOTES[2], served: 1, answering: true});
    assert.match(text, /Its agent has not dialled in yet: nothing can be asked of it until it does\./);
    for (const wrong of [/last said/, /update available/, /before builds were dated/, /Fetch it again|Update the agent/, /is not connected\./]) {
        assert.doesNotMatch(text, wrong);
    }
    const went = Object.assign({}, REMOTES[1], {agent_version: '1.40.0', machine: {can: [], node: 'v24.1.0', user: 'user', updates: null, uptime_ms: null}});
    const said = await text_of(remote_configure, {view: went, served: 1, answering: true});
    assert.match(said, /This machine is not connected\. What is below is what it last said; nothing can be asked of it until its agent dials in again\./);

    // One that is away since before serviceman started has said nothing to this one
    const before = await text_of(remote_configure, {view: Object.assign({}, REMOTES[1], {left_at: null}), served: 1, answering: true});
    assert.match(before, /This machine is not connected: nothing can be asked of it until its agent dials in again\./);
});

test('a service on it waits for it, and is not broken', async function () {
    const [service_note_said, service_state_word, service_trouble_said] = await imported('service_note_said', 'service_state_word', 'service_trouble_said');
    const notes = service('notes', 'vps2');
    assert.strictEqual(service_state_word(notes, REMOTES), 'machine not connected yet');
    assert.strictEqual(service_trouble_said(notes, REMOTES, NOW), '');
    const note = service_note_said(notes, REMOTES[2], NOW);
    assert.deepStrictEqual([note.tone, note.title, note.text, note.action], ['idle', 'vps2 is not connected yet', 'serviceman takes it up there as soon as the machine dials in. The machine\'s page has the line to run there.', 'machine']);
    assert.strictEqual(service_state_word(service('shop', 'server'), REMOTES), 'machine offline');
});

function remote(name, about)
{
    return Object.assign({name, title: null, tags: [], kind: 'server', phase: 'offline', left_at: null, linked_once: true, machine: null, agent_version: null, agent_built: null, unanswered: null, logline: {logs: 'off', dirs: [], endpoint: null}}, about);
}

function service(name, on)
{
    return {name, title: '', type: 'shell', phase: 'stopped', doing: null, held: false, copy: null, remotes: [on], instances: [], said: [], error: null, publish: {hosts: [], port: null}, policy: {start: 'on_demand', instances: {max: 1}}};
}

// A machine's row in Health, by its link alone
function link_row(view)
{
    const state = (view.phase === 'online') ? 'ok' : ((view.left_at === null) ? 'none' : 'bad');
    return {key: `remote:${view.name}`, name: view.name, remote: view.name, service: null, state, checks: [{key: 'link', label: 'Link', state, text: '', detail: null}]};
}

// The whole page with that one machine's page beside it, neither in a browser
async function page_drive(t)
{
    const app = await component_from_page('app');
    const remote_page = await component_from_page('remote_page');
    t.mock.method(globalThis, 'fetch', async () => new Response('{}', {status: 200}));

    // Only now: with a document there vue would draw in it as it is imported
    globalThis.document = {documentElement: {dataset: {theme: 'dark'}}};
    t.after(function () {
        delete globalThis.document;
    });
    const page = component_drive(app, {$refs: {}});
    page.state = {now: NOW, remotes: REMOTES, services: [service('notes', 'vps2')], forwards: [], mounts: [], problems: []};
    return {page, remote_page};
}

function head_of(remote_page, page)
{
    return component_drive(remote_page, {view: page.selected_remote, tab: page.remote_tab, services: page.remote_services, databases_count: null, logline: null, served: null});
}

async function text_of(component, props)
{
    const html = await renderToString(createSSRApp(component, props));
    return html.replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

async function imported(...names)
{
    return Promise.all(names.map(v => import(path.join(PUBLIC, `${v}.js`)).then(vv => vv.default)));
}

// A component of serviceman.js, which only a browser can import whole: the file's code up to where
// it draws the page, given what it imports, but for what only the page's import map finds
async function component_from_page(name)
{
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const names = [];
    const values = [];
    for (const [, imported_name, file] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(imported_name);
        values.push(await import(path.join(PUBLIC, file)).then(v => v.default, () => undefined));
    }
    const code = text.replace(/^import .*$/gm, '').replace(/^const page = createApp/m, `return ${name};\nconst page = createApp`);
    return new Function(...names, `'use strict';\n${code}`)(...values);
}
