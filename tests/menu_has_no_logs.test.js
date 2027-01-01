const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const LOGLINE = {viewer: '/logline/viewer/'};
const LAPTOP = {name: 'laptop', phase: 'online', logline: {logs: 'all', dirs: [], viewer: LOGLINE.viewer}};
const CRM = {name: 'crm', type: 'shell', phase: 'running', doing: null, remotes: ['laptop'], installs: false, app_folder: null, version_folder: null, github: null};

// Two ways to the same lines, side by side, leave a person to guess what sets them apart
test('the ⋯ of a service and of a machine has no way to its lines: the Logs tab beside it is that', async function (t) {
    window_mocked(t);
    const service = await menu_drawn('service_page', {view: CRM, logline: LOGLINE, remotes: [LAPTOP]});
    assert.ok(service.includes('Rename'), service.join(' | '));
    assert.deepStrictEqual(service.filter(v => /logs|logline/i.test(v)), []);
    const machine = await menu_drawn('remote_page', {view: LAPTOP, logline: LOGLINE, remotes: [LAPTOP]});
    assert.ok(machine.includes('Settings'), machine.join(' | '));
    assert.deepStrictEqual(machine.filter(v => /logs|logline/i.test(v)), []);
});

test('a machine\'s Logs tab opens its own lines in Logline, and the form that says where Logline is while nobody has', async function (t) {
    window_mocked(t);
    const remote_logline = await component_from_file('serviceman.js', 'remote_logline');
    assert.match(remote_logline.template, /<button type="button" class="link ll-open" data-words="[^"]+" @click="logline_open">\{\{ \(view\.logline\.viewer === null\) \? 'Set up' : 'Open Logline ↗' \}\}<\/button>/);
    component_drive(remote_logline, {view: LAPTOP}).logline_open();
    assert.deepStrictEqual(window.opened, ['https://serviceman.example.com/logline/viewer/?label=remote%3Alaptop&range=24h']);

    const unset = component_drive(remote_logline, {view: {name: 'laptop', logline: {viewer: null}}});
    unset.logline_open();
    assert.deepStrictEqual([unset.emitted, window.opened.length], [[['logline']], 1]);
});

// The rows of the menu the ⋯ of that page opens, as they are drawn
async function menu_drawn(name, props)
{
    const page = await component_from_file('serviceman.js', name);
    const [template] = /^( *)<span v-if="menu_open" class="item-menu" role="menu">\n[^]*?\n\1<\/span>/m.exec(page.template);
    const app = createSSRApp(Object.assign({}, page, {template, created: undefined, watch: undefined, data: () => Object.assign(page.data(), {menu_open: true})}), props);
    const html = await renderToString(app);
    return Array.from(html.matchAll(/<(\w+) [^>]*role="menuitem"[^>]*>([^<]*)<\/\1>/g), v => v[2]);
}

function window_mocked(t)
{
    const opened = [];
    globalThis.window = {location: {href: 'https://serviceman.example.com/'}, opened, open: v => opened.push(v)};
    t.after(function () {
        delete globalThis.window;
    });
}
