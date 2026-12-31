const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const component_live = require('../modules/data_browser/tests/component_live');
const test = require('node:test');
const {nextTick} = require('vue');

const VIEW = {name: 'notes', type: 'shell', remotes: ['vps1'], publish: {port: 8080}, instances: [], github: null, folder: null, app_folder: null, phase: 'running', doing: null};
const RENAMING = {from: 'notes', to: 'journal'};

// It fell to "No such page" where the status had the new name before the answer to the save was here
test('a service renamed on its page keeps its page, under its new address', async function () {
    const app = await component_from_file('serviceman.js', 'app');
    const cases = [
        ['nothing is renamed', null, ['notes'], 'notes'],
        ['the status is older than the new name', RENAMING, ['notes'], 'notes'],
        ['the status has it', RENAMING, ['journal'], 'journal'],
        ['another page is open by then', RENAMING, ['journal', 'shop'], 'shop'],
        ['it was removed elsewhere meanwhile', RENAMING, ['shop'], 'notes'],
    ];
    for (const [why, renaming, names, name] of cases) {
        const page = {renaming, selected_name: (name === 'shop') ? 'shop' : 'notes', route_replace: false};
        app.watch.state.call(page, {services: names.map(v => ({name: v}))});
        assert.strictEqual(page.selected_name, name, why);
        assert.strictEqual(page.route_replace, (name === 'journal'), `${why}: the old address leads nowhere`);
        assert.strictEqual(page.renaming, names.includes('notes') ? renaming : null, why);
    }
});

test('its Settings stay as they are through its own new name, and are another service\'s anew', async function (t) {
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address) {
        asked.push(address);
        return Response.json({ok: true, text: '{"services": []}', hash: ''});
    });
    globalThis.document = {addEventListener: function () {}, removeEventListener: function () {}, documentElement: {dataset: {}}};
    const page = component_live(await component_from_file('serviceman.js', 'service_page'), {view: VIEW, state: {services: [], remotes: [], defaults: {}}, busy: false, refused: '', port: 3000, remotes: [], names: [], walls: [], tab: 'settings', theme: 'dark', logline: null, control: {}});
    t.after(function () {
        page.close();
        delete globalThis.document;
    });
    const {vm} = page;
    vm.original = {name: 'notes'};
    const key = vm.form_key;
    vm.rename_begun(RENAMING);
    assert.deepStrictEqual(page.emitted, [['renaming', RENAMING]]);
    page.props.view = Object.assign({}, VIEW, {name: 'journal'});
    await nextTick();
    assert.deepStrictEqual([vm.original, vm.form_key, vm.renaming], [{name: 'notes'}, key, null], 'until its entry is read again');
    page.props.view = Object.assign({}, VIEW, {name: 'shop'});
    await nextTick();
    assert.deepStrictEqual([vm.original, vm.form_key], [null, key + 1]);
});
