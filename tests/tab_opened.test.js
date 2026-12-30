const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// "server" pressed on Home opened its Settings, for the settings of another machine looked at an
// hour before
test('a machine opens on its Overview, whichever tab of another was open last', async function (t) {
    const page = await page_drive(t);
    page.home_show();
    page.remote_select_named('laptop');
    page.remote_tab_pick('settings');
    assert.strictEqual(page.route_page, '/remotes/laptop/settings');
    for (const leave of ['home_show', 'remotes_show', 'health_show', 'services_show']) {
        page[leave]();
        page.remote_select_named('server');
        assert.strictEqual(page.route_page, '/remotes/server', leave);
        page.remote_tab_pick('settings');
    }

    // From the page of a service that runs on it
    page.select_named('notes');
    page.remote_select_named('laptop');
    assert.strictEqual(page.route_page, '/remotes/laptop');
});

test('a service opens on its Overview too', async function (t) {
    const page = await page_drive(t);
    page.services_show();
    page.select_named('notes');
    page.tab_pick('logs');
    assert.strictEqual(page.route_page, '/services/notes/logs');
    for (const leave of ['services_show', 'home_show', 'authwall_show']) {
        page[leave]();
        page.select_named('shop');
        assert.strictEqual(page.route_page, '/services/shop', leave);
        page.tab_pick('logs');
    }
});

test('found from another\'s page, a machine or a service opens on the tab that was open there', async function (t) {
    const page = await page_drive(t);
    page.remote_select_named('laptop');
    page.remote_tab_pick('files');
    page.find_pick({kind: 'remote', name: 'server'});
    assert.strictEqual(page.route_page, '/remotes/server/files');
    page.find_pick({kind: 'service', name: 'notes'});
    assert.strictEqual(page.route_page, '/services/notes', 'a machine\'s tab is not a service\'s');
    page.tab_pick('logs');
    page.find_pick({kind: 'service', name: 'shop'});
    assert.strictEqual(page.route_page, '/services/shop/logs');
});

test('what leads to a tab opens it: a machine\'s disk, its lines, what mends a problem', async function (t) {
    const page = await page_drive(t);
    for (const [method, given, address] of [
        ['remote_disks_show', 'server', '/remotes/server/disks'],
        ['remote_logs_show', 'server', '/remotes/server/logs'],
        ['remote_configure_show', 'server', '/remotes/server/configure'],
        ['remote_tab_show', {tab: 'packages', remote: 'server'}, '/remotes/server/packages'],
        ['select_named', 'shop', '/services/shop'],
    ]) {
        page.remotes_show();
        page[method](given);
        assert.strictEqual(page.route_page, address, method);
    }
});

test('a form put away leaves the page under it as it was, and what a form made opens at its front', async function (t) {
    const page = await page_drive(t);
    page.poll = async function () {};
    page.remote_select_named('laptop');
    page.remote_tab_pick('services');
    page.create('laptop');
    page.form_open = false;
    assert.strictEqual(page.route_page, '/remotes/laptop/services');

    page.remote_new();
    await page.remote_saved('server');
    page.remote_form_close();
    assert.strictEqual(page.route_page, '/remotes/server');

    // Saved on its own page, a machine and a service stay where they were
    page.remote_tab_pick('settings');
    await page.remote_saved('server');
    assert.strictEqual(page.route_page, '/remotes/server/settings');
    page.select_named('notes');
    await page.form_saved('notes');
    assert.strictEqual(page.route_page, '/services/notes');
    page.create();
    page.form_open = false;
    page.services_show();
    page.create();
    await page.form_saved('shop');
    page.form_open = false;
    assert.strictEqual(page.route_page, '/services/shop');
});

// Back from a machine to Remotes changed the address, and the machine's page stayed on the screen
test('Back from the page of one thing opens the list it is in', async function (t) {
    const page = await page_drive(t);
    t.after(function () {
        delete globalThis.window;
    });
    const seen = [];
    for (const pathname of ['/remotes/laptop', '/remotes', '/services/notes', '/services', '/remotes/server', '/']) {
        globalThis.window = {location: {pathname, search: ''}};
        page.route_back();
        seen.push([page.route_page, page.head_title]);
    }
    assert.deepStrictEqual(seen, [
        ['/remotes/laptop', 'laptop'],
        ['/remotes', 'Remotes'],
        ['/services/notes', 'notes'],
        ['/services', 'Services'],
        ['/remotes/server', 'server'],
        ['/', 'Home'],
    ]);
});

// The page's own component, driven with no browser: two machines and two services of theirs
async function page_drive(t)
{
    const app = await component_from_file('serviceman.js', 'app');
    t.mock.method(globalThis, 'fetch', async () => new Response('{}', {status: 200}));

    // Only now: with a document there vue would draw in it as it is imported
    globalThis.document = {documentElement: {dataset: {theme: 'dark'}}};
    t.after(function () {
        delete globalThis.document;
    });
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    page_under.back_to([]);
    const page = component_drive(app, {$refs: {}});
    const remotes = ['laptop', 'server'].map(v => ({name: v, title: '', phase: 'online', tags: [], machine: {can: ['files', 'packages'], uptime_ms: 1000}, logline: {endpoint: null}}));
    const services = ['notes', 'shop'].map(v => ({name: v, title: '', type: 'shell', phase: 'up', remotes: ['laptop'], publish: {}}));
    page.state = {remotes, services, forwards: [], mounts: []};
    return page;
}
