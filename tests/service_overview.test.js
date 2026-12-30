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

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-overview-'));

// What serviceman keeps itself, an app folder, a program that may run on two machines, the first of
// them away, an image on any machine with a tag and one that keeps a path, and an address that
// answers somewhere else
const SERVICES = [
    {name: 'games', title: 'Board games', type: 'files', github: 'https://github.com/you/games', publish: {host: 'games.localhost'}},
    {name: 'agency', type: 'external', socket: 'sockets/agency.sock', publish: {host: 'agency.localhost'}},
    {name: 'crm', type: 'shell', remote: 'laptop', command: 'bin/run', cwd: '/srv/crm', image: 'node:26', publish: {host: 'crm.localhost', port: 8080}, env: {MODE: 'plain'}},
    {name: 'backup', type: 'shell', remotes: ['desktop', 'vps1'], command: 'sleep 100000', policy: {start: 'always'}},
    {name: 'llm', type: 'docker', remotes: ['#gpu'], image: 'ollama/ollama', publish: {host: 'llm.localhost', port: 11434}},
    {name: 'grafana', type: 'docker', remote: 'laptop', image: 'grafana/grafana', publish: {host: 'grafana.localhost', port: 3000}, volumes: [{source: '', target: '/var/lib/grafana'}]},
    {name: 'router', type: 'external', upstream: '192.0.2.1:80', publish: {host: 'router.localhost'}},
];
const LOAD = {cpu_busy: 0.11, cores: 8, mem: {total: 8*1024**3, free: 6*1024**3}, disk: {total: 500*1024**3, free: 20*1024**3}};

fs.mkdirSync(path.join(DIR, 'data'));
test.after(() => fs.rmSync(DIR, {recursive: true}));

// What it is, where it is and how it is reached stood on two tabs and in seven cards
test('the Overview of a service says in one card what runs, where, in which folder, at which address and when', async function (t) {
    page_mocked(t);
    const drawn = {};
    for (const {name} of SERVICES) {
        drawn[name] = await drawn_of(name);
    }
    assert.deepStrictEqual(SERVICES.map(v => `${v.name}: ${drawn[v.name].head}`), [
        'games: Board games a folder of files Update from GitHub',
        'agency: App on a socket',
        'crm: App folder run in docker New version…',
        'backup: Program',
        'llm: Docker image',
        'grafana: Docker image',
        'router: Already running',
    ]);
    assert.deepStrictEqual(drawn.games.rows, {
        Runs: 'its own files, kept by serviceman on vps1, from github.com/you/games ↗',
        Address: 'games.localhost ↗0 requests',
        Also: '+ Public address',
    });
    assert.deepStrictEqual(drawn.agency.rows, {
        Runs: 'already runs, and listens on sockets/agency.sock',
        Machine: 'vps1',
        Address: 'agency.localhost ↗0 requests',
        Also: '+ Public address',
    });
    assert.deepStrictEqual(drawn.crm.rows, {
        Runs: 'bin/run in a docker container of node:26, on port 8080',
        Machine: 'laptop · CPU 11% · memory 2 of 8 GB · disk 480 of 500 GB',
        Folder: '/srv/crm · data/ stays through a new version',
        Address: 'crm.localhost ↗0 requests',
        Starts: 'at the first request · sleeps after 10m without one · started again when it crashes',
        Also: '+ Public address+ Port on another machine',
    });
    assert.deepStrictEqual(drawn.backup.rows, {
        Runs: 'sleep 100000 on the machine itself',
        Machine: 'vps1 or desktop',
        Folder: 'services, in its agent\'s folder',
        Address: 'none: it only runs',
        Starts: 'with serviceman, and runs all the time · started again when it crashes',
        Also: '+ Public address+ Port on another machine',
    });
    assert.deepStrictEqual([drawn.llm.rows.Machine, drawn.llm.rows.Keeps], ['any with the tag #gpu', 'nothing: what it writes goes when its container is made again']);
    assert.deepStrictEqual([drawn.grafana.rows.Runs, drawn.grafana.rows.Keeps], ['the docker image grafana/grafana, on port 3000', '/var/lib/grafana · all else goes when its container is made again']);
    assert.deepStrictEqual([drawn.router.rows.Runs, drawn.router.rows.Machine], ['already answers at 192.0.2.1:80', 'reached from the one serviceman runs on']);

    // What is given a variable has the card for it; a page behind no wall is given nothing
    assert.deepStrictEqual(Object.keys(drawn).filter(v => drawn[v].is_given), ['crm', 'backup', 'llm', 'grafana']);
});

// serviceman runs on a machine that is none of these, or that it does not know yet
test('what serviceman keeps itself names no machine while none is known to have it', async function (t) {
    page_mocked(t);
    const state = state_of();
    state.remotes = state.remotes.map(v => Object.assign({}, v, {serviceman_here: false}));
    assert.strictEqual((await drawn_of('games', state)).rows.Runs, 'its own files, kept by serviceman, from github.com/you/games ↗');
    assert.strictEqual((await drawn_of('agency', state)).rows.Machine, 'reached from the one serviceman runs on');
});

test('a machine that is away, and a disk nearly full, are told by their colour', async function (t) {
    page_mocked(t);
    const state = state_of();
    assert.match((await drawn_of('crm', state)).html, /<span class="bad"[^>]*> · disk 480 of 500 GB<\/span>/);
    Object.assign(state.remotes.find(v => v.name === 'laptop'), {phase: 'offline'});
    const away = await drawn_of('crm', state);
    assert.strictEqual(away.rows.Machine, 'laptop · offline');
    assert.match(away.html, /<span class="bad"> · offline<\/span>/);
});

// A folder of files and what already runs elsewhere are never started: nothing is known of them
test('when it ran is under the first card, for what serviceman runs', async function (t) {
    page_mocked(t);
    const drawn = await Promise.all(SERVICES.map(v => drawn_of(v.name)));
    const cards = drawn.map(v => Array.from(v.html.matchAll(/<section class="([^"]*)"[^>]* aria-label="([^"]*)"/g)).map(vv => vv[2]));
    assert.deepStrictEqual(SERVICES.map((v, i) => [v.name, cards[i].join(', ')]), [
        ['games', ''],
        ['agency', ''],
        ['crm', 'When it ran, Variables'],
        ['backup', 'When it ran, Variables'],
        ['llm', 'When it ran, Variables'],
        ['grafana', 'When it ran, Variables'],
        ['router', ''],
    ]);
});

// The page may have walked to another service by the time a save ends: the one saved is named
test('a card saved starts its own service again, and one card is changed at a time', async function () {
    const {template} = await overview_whole();
    assert.match(template, /<service-form .*:locked="\(typed === 'variables'\)".*@restart="\$emit\('restart', view\)"/);
    assert.match(template, /<service-variables .*:locked="\(typed === 'form'\)".*@restart="\$emit\('restart', view\)"/);
    const page = component_drive(await overview_whole(), props_of('crm', state_of()));
    page.typed_set('form', true);
    page.typed_set('variables', false);
    assert.strictEqual(page.typed, 'form', 'the other card had nothing to put away');
    page.typed_set('form', false);
    assert.strictEqual(page.typed, '');
});

test('a new version is asked in its card, and the ask goes once one is picked or it is to be removed', async function (t) {
    page_mocked(t);
    const page = component_drive(await overview_whole(), props_of('crm', state_of()));
    page.is_versioned = true;
    const nothing = {target: {files: []}};
    page.version_picked(nothing);
    assert.deepStrictEqual([page.is_versioned, page.emitted], [true, [['version', nothing]]], 'closed with nothing picked, it asks on');
    const picked = {target: {files: ['crm.zip']}};
    page.version_picked(picked);
    assert.deepStrictEqual([page.is_versioned, page.emitted.length], [false, 2]);
    page.is_versioned = true;
    page.start_asked();
    assert.deepStrictEqual([page.is_versioned, page.emitted[2]], [false, ['asked']]);

    // What takes one: an app folder and a page, not a program, an image or what runs elsewhere
    const drawn = await Promise.all(SERVICES.map(v => drawn_of(v.name)));
    assert.deepStrictEqual(SERVICES.map(v => v.name).filter((v, i) => drawn[i].head.includes('New version…')), ['crm']);
});

// The status of these services, none started, serviceman on vps1
function state_of()
{
    const config = config_from_json({
        control: {host: 'serviceman.localhost'},
        services: SERVICES,
        remotes: ['desktop', 'laptop', 'vps1'].map(v => ({name: v, token: v.repeat(8)})),
    }, DIR);
    return {
        now: 0,
        listen: {port: 3000},
        control: {host: 'serviceman.localhost'},
        defaults: {start: 'on_demand', stop_after_idle: '10m', restart: 'on_failure', request_timeout: '60s'},
        apps: config.apps,
        tailnet: null,
        services: app_from_config(config).services.map(v => Object.assign(view_from_service(v, 0), {held: false})),
        remotes: [remote('desktop', {phase: 'offline'}), remote('laptop', {machine: LOAD}), remote('vps1', {title: 'VPS in Frankfurt', serviceman_here: true})],
    };
}

function remote(name, about)
{
    return Object.assign({name, title: null, tags: [], kind: 'server', phase: 'online', machine: null, logline: {logs: 'off', endpoint: null, dirs: []}, serviceman_here: false}, about);
}

function props_of(name, state)
{
    const entry = SERVICES.find(v => v.name === name);
    return {
        view: state.services.find(v => v.name === name),
        state,
        entry,
        entry_key: 1,
        tied: [],
        forward_labels: [],
        walls: [],
        stands: 'up',
        github_at: (entry.github || '').replace('https://', ''),
    };
}

// The Overview with its first card, which only the page's import map gives it whole
async function overview_whole()
{
    const overview = await component_from_file('service_overview.js', 'service_overview');
    const form = await component_from_file('service_form.js', 'service_form');
    const form_whole = Object.assign({}, form, {components: Object.assign({}, form.components, {'copy-progress': {render: () => null}})});
    return Object.assign({}, overview, {components: Object.assign({}, overview.components, {'service-form': form_whole})});
}

// The Overview of a service as the page draws it: the words of its first card's head, its rows by
// their label, and whether the card of what it is given is there
async function drawn_of(name, state = state_of())
{
    const html = (await renderToString(createSSRApp(await overview_whole(), props_of(name, state)))).replace(/<!--[^]*?-->/g, '');
    const [, head] = /<div class="card-head facts-head">([^]*?)<\/div>/.exec(html);
    const rows = {};
    for (const [, label, says] of html.matchAll(/<span class="fact-label">([^<]*)<\/span>(?:<button[^>]* class="fact-edit"[^]*?<\/button>)?<span class="fact-says">([^]*?)<\/div>/g)) {
        rows[label] = words_of(says, '');
    }
    return {html, head: words_of(head, ' '), rows, is_given: html.includes('aria-label="Variables"')};
}

function words_of(html, between)
{
    return html.replace(/<[^>]+>/g, between).replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim();
}

// The browser's storage, empty, and serviceman with nothing kept for anybody
function page_mocked(t)
{
    t.mock.method(globalThis, 'fetch', async () => new Response('{}', {status: 200}));
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {configurable: true, get: () => ({getItem: () => null, setItem: function () {}})});
    t.after(function () {
        delete globalThis.localStorage;
        if (before !== undefined) {
            Object.defineProperty(globalThis, 'localStorage', before);
        }
    });
}
