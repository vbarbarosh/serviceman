const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');
const view_from_service = require('../src/main/src/helpers/view_from_service');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-machine-'));

// What serviceman keeps itself, files and a socket of its own; what a machine runs, what may run on
// two, the first of them away, or on any with a tag; and an address that answers somewhere else
const SERVICES = [
    {name: 'games', type: 'files', github: 'https://github.com/you/games', publish: {host: 'games.localhost'}},
    {name: 'agency', type: 'external', socket: 'sockets/agency.sock', publish: {host: 'agency.localhost'}},
    {name: 'crm', type: 'shell', remote: 'laptop', command: 'sleep 100000', publish: {host: 'crm.localhost', port: 8080}},
    {name: 'backup', type: 'shell', remotes: ['desktop', 'vps1'], command: 'sleep 100000', policy: {start: 'always'}},
    {name: 'llm', type: 'docker', remotes: ['#gpu'], image: 'ollama/ollama', publish: {host: 'llm.localhost', port: 11434}},
    {name: 'router', type: 'external', upstream: '192.0.2.1:80', publish: {host: 'router.localhost'}},
];

fs.mkdirSync(path.join(DIR, 'data'));
test.after(() => fs.rmSync(DIR, {recursive: true}));

// The page of a folder of files named no machine at all: which one it is on was to be guessed
test('the line under a service\'s name says where it is', async function () {
    const names = SERVICES.map(v => v.name);
    const state = state_of();
    assert.deepStrictEqual(await Promise.all(names.map(v => line_of(state, v))), [
        'a folder of files on vps1 from github.com/you/games',
        'an app on a socket on vps1',
        'a program on laptop',
        'a program on vps1',
        'a docker image on #gpu',
        'already running at 192.0.2.1:80',
    ]);

    // serviceman on a machine that is none of these, or not asked yet
    state.remotes = state.remotes.map(v => Object.assign({}, v, {serviceman_here: false}));
    assert.deepStrictEqual(await Promise.all(names.slice(0, 2).map(v => line_of(state, v))), [
        'a folder of files on serviceman\'s own machine from github.com/you/games',
        'an app on a socket on serviceman\'s own machine',
    ]);
});

// It was said to be on the first machine of its list, which was away: a red pill, and neither Stop
// nor Restart for what ran on the second
test('one that may run on two machines is on the one it runs on, or the one a start would take', async function () {
    const state = state_of();
    const backup = service_of(state, 'backup');
    Object.assign(backup, {phase: 'running', instances: [Object.assign({}, backup.instances[0], {phase: 'running', remote: 'vps1'})]});
    const page = await page_of(state, 'backup');
    assert.deepStrictEqual([page.machine.name, page.acts, page.state_pill.tone, page.machine_now.name], ['vps1', 'running', 'run', 'vps1']);

    Object.assign(backup, {phase: 'stopped', instances: [Object.assign({}, backup.instances[0], {phase: 'stopped', remote: null})]});
    assert.deepStrictEqual([page.machine.name, page.acts], ['vps1', 'stopped']);

    // Every one of them away: it waits for the first
    state.remotes.find(v => v.name === 'vps1').phase = 'offline';
    assert.deepStrictEqual([page.machine.name, page.acts], ['desktop', 'none']);
});

test('its card and its row in the table say its machine, and the find box finds it by that', async function (t) {
    storage_mocked(t);
    const state = state_of();
    const pane = component_drive(await page_import('services_pane.js'), {state});
    assert.deepStrictEqual(pane.rows.map(v => [v.name, v.on, v.machine]), [
        ['agency', 'vps1', 'VPS in Frankfurt'],
        ['backup', 'vps1', 'VPS in Frankfurt +1'],
        ['crm', 'laptop', 'laptop'],
        ['games', 'vps1', 'VPS in Frankfurt'],
        ['llm', '#gpu', '#gpu'],
        ['router', '—', '—'],
    ]);
    pane.filter = 'frankfurt';
    assert.deepStrictEqual(pane.rows.map(v => v.name), ['agency', 'backup', 'games']);

    pane.filter = '';
    const cells = await text_of(await page_import('service_cells.js'), {state, rows: pane.rows, updates: new Map()});
    assert.match(cells, / games games\.localhost served vps1 /);
    assert.match(cells, / router router\.localhost answers Details /, 'on none of the machines');

    state.remotes = state.remotes.map(v => Object.assign({}, v, {serviceman_here: false}));
    assert.deepStrictEqual(pane.rows.filter(v => ['agency', 'games'].includes(v.name)).map(v => [v.on, v.machine]), [['serviceman', 'serviceman'], ['serviceman', 'serviceman']]);
});

// Its page and its count left out what serviceman keeps on it. Its agent away, that is served all the
// same: only what the agent runs waits for it
test('a machine\'s own services have what serviceman keeps there', async function () {
    const [services_pane, remotes_pane, find_palette] = await Promise.all(['services_pane.js', 'remotes_pane.js', 'find_palette.js'].map(page_import));
    const state = state_of();
    const names = ['games', 'agency', 'backup'];
    assert.deepStrictEqual(component_drive(services_pane, {state, remote: 'vps1', embedded: true}).rows.map(v => v.name), names);
    const app = await component_from_file('serviceman.js', 'app');
    const vps1 = state.remotes.find(v => v.name === 'vps1');
    const services = app.computed.remote_services.call({state, selected_remote: vps1});
    assert.deepStrictEqual(services.map(v => v.name), names);
    const palette = component_drive(find_palette, {state, remote_tabs: [], service_tabs: []});
    assert.strictEqual(palette.items.find(v => v.key === 'remote vps1').sub, 'online · 3 services');
    assert.strictEqual(palette.items.find(v => v.key === 'remote laptop').sub, 'online · 1 service');
    assert.ok(palette.items.find(v => v.key === 'service games').words.includes('vps1'));

    vps1.phase = 'offline';
    const card = component_drive(remotes_pane, {state}).cards.find(v => v.name === 'vps1');
    assert.deepStrictEqual([card.services, card.line], [3, 'not linked since serviceman started; backup waits for it']);
    const remote_page = await component_from_file('serviceman.js', 'remote_page');
    assert.strictEqual(component_drive(remote_page, {view: vps1, services}).down, 'Not linked since serviceman started · backup waits for it');
    const games = await page_of(state, 'games');
    assert.deepStrictEqual([games.machine.name, games.machine_now], ['vps1', null], 'no note says its machine is offline');
});

test('Home, the Map and its Settings name the machine serviceman keeps it on', async function () {
    const [home_pane, map_pane] = await Promise.all(['home_pane.js', 'map_pane.js'].map(page_import));
    const state = state_of();
    const home = component_drive(home_pane, {state});
    assert.deepStrictEqual(state.services.map(v => home.service_cell(v).title.split('\n')[1]), [
        'served · Folder of files on vps1',
        'answers · App on a socket on vps1',
        'asleep · Program on laptop',
        'stopped · Program on vps1',
        'asleep · Docker image on #gpu',
        'answers · Already running',
    ]);
    assert.strictEqual(component_drive(map_pane, {state}).graph.nodes.find(v => v.id === 'm:').sub, 'serviceman, on VPS in Frankfurt');
    const form = component_drive(await component_from_file('service_form.js', 'service_form'), {original: SERVICES[0], names: [], remotes: state.remotes, tied: [], stands: 'served'});
    assert.deepStrictEqual(form.summary_of('runs', form.model).lines, ['kept by serviceman on vps1', 'from github.com/you/games']);
});

// The status of these services, none started, serviceman's container among those of vps1
function state_of()
{
    const config = config_from_json({
        control: {host: 'serviceman.localhost'},
        services: SERVICES,
        remotes: ['desktop', 'laptop', 'vps1'].map(v => ({name: v, token: v.repeat(8)})),
    }, DIR);
    return {
        now: 0,
        agent_built: 1,
        listen: {port: 3000},
        control: {host: 'serviceman.localhost'},
        apps: config.apps,
        boards: [],
        tailnet: null,
        services: app_from_config(config).services.map(v => Object.assign(view_from_service(v, 0), {held: false})),
        remotes: [remote('desktop', {phase: 'offline'}), remote('laptop'), remote('vps1', {title: 'VPS in Frankfurt', serviceman_here: true})],
    };
}

function remote(name, about)
{
    return Object.assign({name, title: null, tags: [], kind: 'server', phase: 'online', left_at: null, linked_once: true, machine: null, agent_version: null, agent_built: 1, unanswered: null, logline: {logs: 'off'}, serviceman_here: false}, about);
}

function service_of(state, name)
{
    return state.services.find(v => v.name === name);
}

async function page_of(state, name)
{
    return component_drive(await component_from_file('serviceman.js', 'service_page'), {view: service_of(state, name), state, remotes: state.remotes});
}

// The first part of the line under a service's name, drawn: what it is and where
async function line_of(state, name)
{
    const {template, computed} = await component_from_file('serviceman.js', 'service_page');
    const [line] = /<span>\{\{ kind_said \}\}.*<\/span>/.exec(template);
    const view = service_of(state, name);
    return (await text_of({template: line, props: ['view', 'state', 'remotes'], computed}, {view, state, remotes: state.remotes})).trim();
}

async function text_of(component, props)
{
    const html = await renderToString(createSSRApp(component, props));
    return html.replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, '\'').replace(/\s+/g, ' ');
}

async function page_import(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}

// The browser's own storage, empty
function storage_mocked(t)
{
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {configurable: true, get: () => ({getItem: () => null, setItem: function () {}})});
    t.after(function () {
        delete globalThis.localStorage;
        if (before !== undefined) {
            Object.defineProperty(globalThis, 'localStorage', before);
        }
    });
}
