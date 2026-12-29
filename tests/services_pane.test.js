const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const path = require('path');
const test = require('node:test');
const view_from_service = require('../src/main/src/helpers/view_from_service');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// One service of every kind, not in the alphabet's order, `backup` with no address of its own
const SERVICES = [
    {name: 'grafana', title: 'Charts', type: 'docker', remote: 'server', image: 'grafana/grafana:11.2.0', publish: {hosts: ['grafana.localhost', 'metrics.example.com'], port: 3000}},
    {name: 'crm', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/crm', publish: {host: 'crm.localhost', port: 8080}},
    {name: 'holiday-map', type: 'files', github: 'https://github.com/you/holiday-map', publish: {host: 'holiday-map.localhost'}},
    {name: 'router', type: 'external', upstream: '192.0.2.1:80', publish: {host: 'router.localhost'}},
    {name: 'backup', type: 'shell', remote: 'vps1', command: 'sleep 100000', policy: {start: 'always'}},
    {name: 'agency', type: 'external', remote: 'laptop', socket: '~/agency.sock', publish: {host: 'agency.localhost'}},
];

test('Services: cards by name to open, a table in the config\'s order, and the one picked is kept', async function (t) {
    const kept = storage_mocked(t);
    const pane = await pane_of({});
    assert.deepStrictEqual([pane.as_cards, pane.rows.map(v => v.title)], [true, ['agency', 'backup', 'Charts', 'crm', 'holiday-map', 'router']]);
    assert.deepStrictEqual(pane.rows.slice(0, 3).map(v => [v.url, v.path]), [
        ['http://agency.localhost:3000/', '/services/agency'],
        ['', '/services/backup'],
        ['http://grafana.localhost:3000/', '/services/grafana'],
    ]);

    pane.click_view('table');
    assert.deepStrictEqual([pane.as_cards, pane.rows.map(v => v.name)], [false, SERVICES.map(v => v.name)]);
    assert.deepStrictEqual(kept, {'serviceman.services_view': 'table'});
    assert.strictEqual((await pane_of({})).as_cards, false, 'opened again');

    // A machine's own page has its services alone, always as the table
    pane.click_view('cards');
    const on_vps1 = await pane_of({remote: 'vps1', embedded: true});
    assert.deepStrictEqual([on_vps1.as_cards, on_vps1.rows.map(v => v.name), on_vps1.page_link], [false, ['crm', 'backup'], null]);
});

test('Services: the find box finds by name, kind, machine, address or image, and Enter opens what it found', async function (t) {
    storage_mocked(t);
    const opened = [];
    globalThis.window = {open: v => opened.push(v)};
    t.after(() => delete globalThis.window);
    const pane = await pane_of({});
    function found(text) {
        pane.filter = text;
        return pane.rows.map(v => v.name);
    }
    assert.deepStrictEqual(['charts', 'grafana', 'app folder', 'falkenstein', 'router.local', 'metrics.example', '11.2.0', 'nothing'].map(v => found(v).join(' ')), [
        'grafana',
        'grafana',
        'crm holiday-map',
        'backup crm',
        'router',
        'grafana',
        'grafana',
        '',
    ]);

    // The first of every word, as a click on each does
    assert.deepStrictEqual(found('crm charts'), ['grafana']);
    pane.found_open();
    assert.deepStrictEqual([opened, pane.emitted], [['http://crm.localhost:3000/', 'http://grafana.localhost:3000/'], []]);

    // One with no address opens its page; in the table every one does
    found('backup');
    pane.found_open();
    pane.click_view('table');
    found('charts');
    pane.found_open();
    assert.deepStrictEqual([opened.length, pane.emitted], [2, [['select', 'backup'], ['select', 'grafana']]]);

    assert.strictEqual(pane.current_now, 0);
    found('');
    assert.strictEqual(pane.current_now, -1, 'Enter opens nothing while nothing is looked for');
});

test('a card has what its service takes: a new version, dropped on it too, and its socket to copy', async function () {
    const service_cells = await page_import('service_cells.js');
    const state = state_of({});
    const cells = component_drive(service_cells, {state, rows: [], updates: new Map()});
    assert.deepStrictEqual(state.services.filter(v => cells.takes_version(v)).map(v => v.name), ['crm', 'holiday-map']);
    assert.strictEqual(cells.socket_place(state.services.find(v => v.name === 'agency')), '~/agency.sock on laptop');

    // On any other the drop is left to the page around it
    const transfer = {};
    const heard = [];
    for (const service of state.services) {
        const event = {dataTransfer: transfer, preventDefault: () => heard.push(service.name), stopPropagation: function () {}};
        cells.dragged_over(event, service);
        assert.strictEqual(cells.over, cells.takes_version(service) ? service.name : null);
        cells.dropped_on(event, service);
        assert.strictEqual(cells.over, null);
    }
    assert.deepStrictEqual(heard, ['crm', 'crm', 'holiday-map', 'holiday-map']);
    assert.deepStrictEqual(cells.emitted, [['dropped', transfer, 'crm'], ['dropped', transfer, 'holiday-map']]);
});

test('Settings of every app: their page at each of its names, the wall in front, their ports', async function (t) {
    const apps_every = await page_import('apps_every.js');
    const tailnet = {name: 'serviceman.tail1234.ts.net', https: true, https_off: null};
    const state = state_of({tailnet});
    const every = component_drive(apps_every, {state});
    assert.deepStrictEqual([every.wall, every.tailnet_on, every.page_links.map(v => v.href)], ['', true, ['http://apps.localhost:3000/', 'http://serviceman.tail1234.ts.net:3000/']]);

    const asks = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        asks.push([options.method, url, options.body]);
        return new Response('{}', {status: 200});
    });
    await every.change_wall_all('authwall');
    await every.change_wall_all('');
    await every.change_tailnet(false);
    assert.deepStrictEqual(asks, [
        ['PUT', '/api/v1/apps', '{"auth":"authwall"}'],
        ['PUT', '/api/v1/apps', '{"auth":null}'],
        ['PUT', '/api/v1/apps', '{"tailnet":false}'],
    ]);
    assert.deepStrictEqual(every.emitted, [['saved'], ['saved'], ['saved']]);

    // Off the tailnet their page is on this computer alone, and a name a service has is that service's
    const off = component_drive(apps_every, {state: state_of({tailnet, apps: {ports: null}})});
    assert.deepStrictEqual([off.tailnet_on, off.page_links.map(v => v.where)], [false, ['on this computer']]);
    const taken = state_of({services: [{name: 'apps', type: 'files', publish: {host: 'apps.localhost'}}]});
    assert.deepStrictEqual(component_drive(apps_every, {state: taken}).page_links, []);
});

async function pane_of(props)
{
    return component_drive(await page_import('services_pane.js'), Object.assign({state: state_of({})}, props));
}

async function page_import(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}

// The status as serviceman gives it, of the services and apps of a config
function state_of({services, apps, tailnet})
{
    const config = config_from_json({
        control: {host: 'serviceman.localhost'},
        apps: apps || {},
        services: services || SERVICES,
        remotes: ['laptop', 'server', 'vps1'].map(v => ({name: v, token: v.repeat(8)})),
    }, '/srv/serviceman');
    return {
        now: 0,
        listen: {port: 3000},
        control: {host: 'serviceman.localhost'},
        apps: config.apps,
        tailnet: tailnet || null,
        services: app_from_config(config).services.map(v => view_from_service(v, 0)),
        remotes: [{name: 'laptop', title: 'Laptop'}, {name: 'server', title: 'Home server'}, {name: 'vps1', title: 'Falkenstein'}].map(v => Object.assign({phase: 'online', tags: []}, v)),
    };
}

// The browser's own storage, empty: what the page keeps there is in the object given back
function storage_mocked(t)
{
    const out = {};
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const storage = {
        getItem: v => (Object.hasOwn(out, v) ? out[v] : null),
        setItem: function (name, value) {
            out[name] = value;
        },
    };
    Object.defineProperty(globalThis, 'localStorage', {configurable: true, get: () => storage});
    t.after(function () {
        delete globalThis.localStorage;
        if (before !== undefined) {
            Object.defineProperty(globalThis, 'localStorage', before);
        }
    });
    return out;
}
