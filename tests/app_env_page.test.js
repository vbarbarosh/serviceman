const assert = require('assert');
const component_from_file = require('./component_from_file');
const component_live = require('../modules/data_browser/tests/component_live');
const test = require('node:test');
const timers = require('timers/promises');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const NOTES = {name: 'notes', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/notes', env: {MODE: 'plain'}, publish: {hosts: ['notes.localhost'], port: 8080}};
const KEPT = [{service: 'notes', name: 'APP_TOKEN', length: 40}, {service: 'notes', name: 'APP_URL', length: 25}, {service: 'shop', name: 'OTHER', length: 3}];
const FORM = {original: NOTES, source: null, remotes: [], names: ['notes'], walls: [], tied: [], forward_labels: [], start: '', port: 3000, redir: null, stands: 'up', remote: null};

// What a page reads of its browser before it is drawn
globalThis.window = {addEventListener: function () {}, removeEventListener: function () {}};
globalThis.location = {protocol: 'http:', hostname: 'serviceman.localhost', host: 'serviceman.localhost:3001'};

test('an app\'s form has the variables kept for it by name and length, and saves what is typed over or taken away apart from its config', async function (t) {
    const door = door_as(t, KEPT);
    const page = await form_live(t, FORM);
    page.vm.section_open('runs');
    await nextTick();
    assert.strictEqual(page.vm.fold_says, 'port 8080, in node:26-alpine, no install or update lines, 3 variables');
    page.vm.fold_open = true;
    const drawn = await form_drawn(page);
    for (const text of ['value="APP_TOKEN"', '40 characters kept — type to replace', 'value="APP_URL"', '25 characters kept — type to replace', 'not in the config, and no page shows their values']) {
        assert.ok(drawn.includes(text), text);
    }
    assert.strictEqual(page.vm.env_kept_says({length: 1}), '1 character kept — type to replace');
    assert.strictEqual(drawn.includes('OTHER'), false, 'another service\'s are not its own');
    assert.strictEqual(page.vm.config_text.includes('APP_'), false, 'nor are they in the entry it shows');

    // Opened and left as it is, nothing waits for Save; a value typed, and one taken away, do
    assert.deepStrictEqual([page.vm.changed_ids, page.vm.foot_changes], [[], []]);
    page.vm.m.env_kept[1].value = ' https://two.example.com ';
    page.vm.row_drop(page.vm.m.env_kept, page.vm.m.env_kept[0]);
    assert.deepStrictEqual([page.vm.changed_ids, page.vm.foot_changes], [['runs'], ['variables changed']]);
    page.vm.section_cancel();
    assert.deepStrictEqual([page.vm.changed_ids, page.vm.m.env_kept.map(v => v.name)], [[], ['APP_TOKEN', 'APP_URL']], 'Cancel puts both back');

    page.vm.section_open('runs');
    page.vm.m.env_kept[1].value = ' https://two.example.com ';
    page.vm.row_drop(page.vm.m.env_kept, page.vm.m.env_kept[0]);
    door.asked.length = 0;
    assert.strictEqual(await page.vm.section_save(), true, page.vm.note);
    assert.deepStrictEqual(door.asked.map(v => [v.method, v.address]), [['PUT', '/api/v1/services/notes'], ['POST', '/api/v1/secrets'], ['POST', '/api/v1/secrets']]);
    assert.deepStrictEqual(door.asked[0].body.service.env, {MODE: 'plain'});
    assert.deepStrictEqual(door.asked.slice(1).map(v => v.body), [{service: 'notes', name: 'APP_TOKEN', value: '', env: true}, {service: 'notes', name: 'APP_URL', value: ' https://two.example.com ', env: true}]);
    assert.deepStrictEqual(page.vm.model.env_kept.map(v => [v.name, v.value, v.length]), [['APP_URL', '', 25]], 'the box is empty again');
});

test('a variable of the config under a kept name is said at once, and one serviceman refuses keeps the card open with why', async function (t) {
    const door = door_as(t, KEPT);
    const page = await form_live(t, FORM);
    page.vm.section_open('runs');
    page.vm.row_add(page.vm.m.env, {name: 'APP_URL', value: 'https://three.example.com'});
    await nextTick();
    assert.strictEqual(page.vm.problems.env, 'APP_URL is there twice, and the one kept for it wins: type its new value there, or take one of the two away.');
    assert.deepStrictEqual([page.vm.fold_open, page.vm.fold_shown], [false, true], 'it is not folded away');
    assert.ok((await form_drawn(page)).includes('APP_URL is there twice'));
    door.asked.length = 0;
    assert.deepStrictEqual([await page.vm.section_save(), door.asked], [false, []], 'nothing is sent');

    page.vm.row_drop(page.vm.m.env, page.vm.m.env[1]);
    page.vm.m.env_kept[1].value = 'x';
    door.refuse = 'notes is busy taking its new version: try again when it is done';
    assert.strictEqual(await page.vm.section_save(), false);
    assert.deepStrictEqual([page.vm.note, page.vm.m.env_kept[1].value], [`the variable APP_URL: ${door.refuse} — the rest is saved`, 'x']);
});

test('a copy of an app says which variables it does not get, and one whose secrets could not be read says so', async function (t) {
    door_as(t, KEPT);
    const page = await form_live(t, Object.assign({}, FORM, {original: null, source: NOTES, stands: ''}));
    assert.deepStrictEqual(page.vm.source_env_names, ['APP_TOKEN', 'APP_URL']);
    assert.ok((await form_drawn(page)).includes('APP_TOKEN, APP_URL: kept for notes out of its config, so not copied.'));

    const door = door_as(t, KEPT);
    door.refuse = 'the disk of the state folder is full';
    const other = await form_live(t, FORM);
    other.vm.section_open('runs');
    await nextTick();
    other.vm.fold_open = true;
    assert.ok((await form_drawn(other)).includes('The secrets could not be read: the disk of the state folder is full'));
});

test('Secrets lists the variables kept for the apps among what services hold, and takes one away as a variable', async function (t) {
    const door = door_as(t, KEPT.slice(0, 1), [{service: 'notes', name: 'APP_TOKEN', length: 12}]);
    const page = component_live(await component_from_file('secrets_form.js', 'secrets_form'), {});
    t.after(page.close);
    await settled();
    assert.deepStrictEqual(page.vm.rows.map(v => [v.name, v.users, v.length, v.env]), [['APP_TOKEN', 'notes', 12, undefined], ['APP_TOKEN', 'notes', 40, true]]);
    assert.strictEqual(new Set(page.vm.rows.map(page.vm.row_key)).size, 2, 'a secret and a variable of one name are two rows');
    assert.deepStrictEqual([page.vm.chips.map(v => v.count), page.vm.foot.map(v => v.text)], [[2, 0, 2], ['2 secrets', '0 in the library', '2 held by services']]);
    door.asked.length = 0;
    door.env = [];
    await page.vm.drop(page.vm.rows[1]);
    assert.deepStrictEqual(door.asked.map(v => v.body), [{service: 'notes', name: 'APP_TOKEN', value: '', env: true}]);
    assert.deepStrictEqual([page.vm.note, page.vm.rows.length], ['APP_TOKEN is gone', 1]);
});

// serviceman's answers for one test: what it keeps, or `refuse`, its words for a question to the
// secrets' door; `asked` is what it was asked, in order
function door_as(t, env, services = [])
{
    const out = {asked: [], refuse: null, env};
    const before = globalThis.fetch;
    globalThis.fetch = async function (address, options) {
        const {method, body} = Object.assign({method: 'GET'}, options);
        out.asked.push({method, address, body: (body === undefined) ? undefined : JSON.parse(body)});
        const refused = (out.refuse !== null) && address.startsWith('/api/v1/secrets');
        const answer = refused ? {error: out.refuse} : {ok: true, global: [], services, env: out.env};
        return {ok: (refused === false), status: refused ? 409 : 200, json: async () => answer};
    };
    t.after(() => (globalThis.fetch = before));
    return out;
}

async function form_live(t, props)
{
    const page = component_live(await component_from_file('service_form.js', 'service_form'), props);
    t.after(page.close);
    await settled();
    return Object.assign(page, {given: props});
}

// The form as it is drawn with what the live one holds now
async function form_drawn(page)
{
    await nextTick();
    const component = Object.assign({}, await component_from_file('service_form.js', 'service_form'), {created: undefined, mounted: undefined, watch: undefined, data: () => Object.assign({}, page.vm.$data)});
    const app = createSSRApp(component, page.given);

    // The File Manager's folder field, which only the page's import map finds, is not drawn
    app.config.warnHandler = function () {};
    const html = await renderToString(app);
    return html.replace(/&#39;/g, '\'');
}

async function settled()
{
    for (let i = 0; i < 5; i++) {
        await timers.setImmediate();
    }
    await nextTick();
}
