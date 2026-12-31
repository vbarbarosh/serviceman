const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const os = require('os');
const page_fetch_begin = require('./page_fetch_begin');
const path = require('path');
const profile_from_db = require('../src/main/src/helpers/profile_from_db');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const REMOTES = {laptop: 'cccccccccccccccccccccccccccccccc', desktop: 'dddddddddddddddddddddddddddddddd', vps1: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'};
const AGENT = {label: 'the notes agent', remotes: ['laptop', 'desktop'], rights: ['files_read'], folders: ['~/notes']};

test('a level, a folder and a machine changed on a token\'s page are said in its bar, put back by Cancel and written by one Save', async function (t) {
    const running = await serviceman_start(t);
    const item = await token_make(running, AGENT);
    const page = await page_of(t, running, item);
    assert.deepStrictEqual(page.vm.changes, []);

    level_press(page.vm, 'Files', 'write');
    page.vm.folder_set(1, '~/wiki');
    page.vm.remotes_chosen = ['laptop'];
    const changes = ['Files Read → Write', 'folder ~/wiki added', 'machine desktop removed'];
    assert.deepStrictEqual(page.vm.changes, changes.filter(v => (v !== 'folder ~/wiki added')), 'there is one field yet');
    page.vm.folders = '~/notes\n';
    page.vm.folder_set(1, '~/wiki');
    assert.deepStrictEqual([page.vm.folder_rows, page.vm.changes], [['~/notes', '~/wiki'], changes]);
    assert.deepStrictEqual(['~/notes', '~/wiki', ''].map(page.vm.is_folder_new), [false, true, false]);
    assert.deepStrictEqual(await bar_drawn(page.vm), `3 changes: ${changes.join(' ')} Cancel Save`);

    page.vm.click_cancel();
    assert.deepStrictEqual([page.vm.changes, page.vm.folder_rows, page.vm.remotes_chosen, page.vm.form_item.rights], [[], ['~/notes'], ['laptop', 'desktop'], ['files_read']]);
    assert.deepStrictEqual((await tokens_read(running)).tokens, [item], 'nothing was written');

    level_press(page.vm, 'Files', 'write');
    page.vm.remotes_chosen = ['laptop'];
    page.vm.label = 'the agent of the notes';
    await page.vm.click_save();
    const [kept] = (await tokens_read(running)).tokens;
    assert.deepStrictEqual([kept.label, kept.rights, kept.remotes, kept.folders], ['the agent of the notes', ['files'], ['laptop'], ['~/notes']]);
    assert.deepStrictEqual([page.vm.changes, page.vm.saved_says, page.vm.note], [[], 'Saved', '']);
    assert.strictEqual(await bar_drawn(page.vm), 'Saved');
    assert.deepStrictEqual(page.emitted.map(v => v[0]), ['saved']);

    // What it is measured by now is what was saved, and Saved gives way to the next change
    page.vm.label = 'the notes agent';
    await page.vm.$nextTick();
    assert.deepStrictEqual([page.vm.changes, page.vm.saved_says], [['label the agent of the notes → the notes agent'], '']);
    page.vm.click_cancel();
    assert.strictEqual(page.vm.label, 'the agent of the notes');
});

test('Save with something wrong writes nothing and marks what to put right; one refused stays typed, with the reason in the bar', async function (t) {
    const running = await serviceman_start(t);
    const item = await token_make(running, AGENT);
    const page = await page_of(t, running, item);
    page.vm.folder_drop(0);
    page.vm.label = '';
    assert.deepStrictEqual([page.vm.folder_rows, page.vm.wrongs], [[''], {}], 'a field to type in is left, and nothing is said before Save');
    await page.vm.click_save();
    assert.deepStrictEqual(page.vm.wrongs, {label: 'It wants a label first.', folders: 'Its files want a folder.'});
    assert.deepStrictEqual([page.emitted, (await tokens_read(running)).tokens], [[], [item]]);
    assert.strictEqual(page.vm.note, 'It wants a label first.', 'the page\'s own words: serviceman was not asked');

    // Put right, a mark goes at once, not with the next Save
    page.vm.folder_set(0, '~/notes-more');
    assert.deepStrictEqual(page.vm.wrongs, {label: 'It wants a label first.'});
    page.vm.label = 'x'.repeat(200);
    await page.vm.click_save();
    assert.deepStrictEqual([page.vm.bad, page.vm.note, page.vm.label.length, page.vm.saved_says], [true, 'a token has a label: one line, up to 100 characters', 200, '']);
    assert.ok((await bar_drawn(page.vm)).endsWith('a token has a label: one line, up to 100 characters Cancel Save'));
    page.vm.click_cancel();
    assert.deepStrictEqual([page.vm.changes, page.vm.note], [[], '']);
    page.vm.label = '';
    assert.deepStrictEqual(page.vm.wrongs, {}, 'nothing is wrong again until the next Save');
});

// A machine takes its name off the tokens as it goes; one that went before it did so stands on them until the
// config changes next, and serviceman takes no machine it does not know: every Save of such a token was refused
test('a machine that is gone is no change, and the next Save leaves it out', async function (t) {
    const running = await serviceman_start(t);
    const item = await token_make(running, AGENT);
    const page = await page_of(t, running, item, {remotes: ['laptop', 'vps2']});
    assert.deepStrictEqual([page.vm.changes, page.vm.remotes_chosen], [[], ['laptop']]);
    page.vm.label = 'the agent';
    assert.deepStrictEqual(page.vm.changes, ['label the notes agent → the agent']);
    await page.vm.click_save();
    assert.deepStrictEqual([page.vm.note, page.vm.saved_says], ['', 'Saved']);
    const [kept] = (await tokens_read(running)).tokens;
    assert.deepStrictEqual([kept.label, kept.remotes], ['the agent', ['laptop']]);
});

test('what is typed stays as the history renews the token, and as a save is on its way', async function (t) {
    const answers = [];
    t.mock.method(globalThis, 'fetch', () => new Promise(v => answers.push(v)));
    const token_form = await module_of('token_form');
    const page = component_live(token_form, {token: token_of({used_at: null}), remotes: ['laptop'], services: [], services_on: {}});
    t.after(page.close);
    page.vm.label = 'one';
    page.props.token = token_of({used_at: '2026-12-23T15:41:07.123Z'});
    await page.vm.$nextTick();
    assert.deepStrictEqual([page.vm.label, page.vm.changes], ['one', ['label the notes agent → one']]);

    const saving = page.vm.click_save();
    page.vm.label = 'one and two';
    answers[0](Response.json({item: token_of({label: 'one'}), forwards_set_aside: ['db']}));
    await saving;
    assert.deepStrictEqual([page.vm.label, page.vm.changes], ['one and two', ['label one → one and two']], 'the next change');
    assert.deepStrictEqual([page.vm.bad, page.vm.note, page.vm.saved_says], [false, 'Saved; set aside, as it may no longer hold it: db', ''], 'what became of its forwards stays');
});

test('a revoked token\'s page is there to be read: nothing in it can be pressed or typed in, no bar comes, and what was typed is put back', async function (t) {
    const token_form = await module_of('token_form');
    const props = {remotes: ['laptop', 'vps1'], services: [], services_on: {}};
    const revoked = token_of({revoked_at: '2026-12-23T16:00:00.000Z', rights: ['files', 'terminals_fenced'], folders: ['~/notes']});
    const html = await renderToString(createSSRApp(token_form, Object.assign({token: revoked}, props)));
    const [, cards] = html.match(/<fieldset([^>]*)>.*<\/fieldset>/s);
    assert.match(cards, / disabled/);
    assert.match(cards, / title="the notes agent is revoked: there is nothing to change in it any more"/);
    assert.deepStrictEqual([...html.replace(/<fieldset.*<\/fieldset>/s, '').matchAll(/<(?:button|input)|svc-set-foot/g)], [], 'and no control stands outside them');

    const page = component_live(token_form, Object.assign({token: token_of({})}, props));
    t.after(page.close);
    page.vm.label = 'never saved';
    page.props.token = revoked;
    await page.vm.$nextTick();
    assert.deepStrictEqual([page.vm.is_revoked, page.vm.label, page.vm.changes], [true, 'the notes agent', []]);
    const opened = component_live(token_form, Object.assign({token: revoked}, props));
    t.after(opened.close);
    assert.deepStrictEqual([opened.vm.fenced, opened.vm.fence_query], [true, ''], 'and its machines are asked nothing');
});

test('the head of a token\'s page says since when it is there, and a row of the list only when it was used', async function () {
    const tokens_form = await module_of('tokens_form');
    const page = component_live(tokens_form, {});
    page.close();
    const [used, unused] = [{used_at: new Date(Date.now() - 2000).toISOString(), rotated_at: '2026-11-03T10:00:00.000Z'}, {used_at: null, rotated_at: null}].map(v => token_of(Object.assign({made_at: '2026-10-16T09:00:00.000Z'}, v)));
    assert.match(page.vm.head_text(used), /^used \ds ago · made 16 October 2026 · rotated 3 November 2026$/);
    assert.strictEqual(page.vm.head_text(unused), 'not used yet · made 16 October 2026');
    assert.doesNotMatch(tokens_form.template, /Change…/);
});

// The room an article keeps under its last line held the bar off the foot of the window, and on a phone the
// bar came over the very field that was typed in
test('the bar of a token\'s page stands at the foot of the window, and its fields stand clear of it', function () {
    const styles = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const [, room] = styles.match(/\narticle \{\n[^}]*\n    padding: 24px var\(--page-x\) (\d+px);\n/);
    assert.match(styles, new RegExp(`\\n\\.tk-page \\{\\n    --svc-bar: 60px;\\n\\n    margin-bottom: -${room};\\n\\}`));
    assert.match(styles, new RegExp(`\\n\\.tk-page > \\.svc-set-foot \\{\\n    bottom: -${room};\\n\\}`));
    assert.match(styles, /\n\.tk-page > \.svc-set \{\n    --svc-bar: inherit;\n\}/, 'its fields know how high it stands');
    assert.match(styles, /\n    \.tk-page \{\n        --svc-bar: 142px;\n    \}/, 'as an app\'s Settings on a phone');
});

// Forty machines, a path and a name with no space in them ran out of their card
test('the cards of a token keep to their width whatever is in them', function () {
    const styles = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(styles, /\n\.svc-set-rows \{\n    display: grid;\n    grid-template-columns: minmax\(0, 1fr\);\n/);
    assert.match(styles, /\nfieldset\.svc-set-cards \{\n    min-width: 0;\n/);
    assert.match(styles, /\n\.tk-machines \{\n    display: grid;\n    grid-template-columns: repeat\(auto-fill, minmax\(8\.5rem, 1fr\)\);\n/);
    for (const selector of ['.tk-machines > .check > span', '.tk-made-apps > a']) {
        assert.ok(styles.includes(`\n${selector} {\n    min-width: 0;\n    overflow-wrap: anywhere;\n}`), selector);
    }
});

// A token's page as it is opened: over what the list has read, asking this serviceman. `more` is what the
// token has besides
async function page_of(t, running, item, more = {})
{
    t.after(page_fetch_begin(running.control));
    const listed = await tokens_read(running);
    const page = component_live(await module_of('token_form'), {token: Object.assign({}, listed.tokens.find(v => (v.id === item.id)), more), remotes: listed.remotes, services: listed.services, services_on: listed.services_on});
    t.after(page.close);
    return page;
}

// The words of the bar, as they are read; '' for no bar
async function bar_drawn(vm)
{
    const changes_bar = await module_of('changes_bar');
    const html = await renderToString(createSSRApp({components: {'changes-bar': changes_bar}, data: () => ({changes: vm.changes, busy: vm.busy, saved: vm.saved_says, note: vm.note, bad: vm.bad}), template: '<changes-bar :changes="changes" :saving="busy" :saved="saved" :note="note" :bad="bad"><button>Cancel</button><button>Save</button></changes-bar>'}));
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function level_press(vm, label, level)
{
    vm.level_pick(vm.sections.find(v => (v.label === label)), level);
}

function token_of(more)
{
    return Object.assign({id: 'a1', label: 'the notes agent', remotes: ['laptop'], rights: ['status'], folders: [], fence_with: [], services: [], apps_own: false, apps: [], made_at: '2026-12-01T10:00:00.000Z', used_at: null, rotated_at: null, revoked_at: null}, more);
}

async function module_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// serviceman with three machines, none dialled in; stopped when the test ends
async function serviceman_start(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-token-page-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const config_path = path.join(dir, 'serviceman.json');
    fs.writeFileSync(config_path, JSON.stringify({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(REMOTES).map(v => ({name: v, token: REMOTES[v]})),
        services: [],
    }, null, 4));
    const app = app_from_config(await profile_from_db(config_path));
    app.state_dir = path.join(dir, 'data');
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
    });
    return {control: servers.control.address().port};
}

async function token_make(running, body)
{
    const made = await call(running, 'POST', '/api/v1/tokens', body);
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    return (await tokens_read(running)).tokens.find(v => (v.id === made.body.item.id));
}

async function tokens_read(running)
{
    return (await call(running, 'GET', '/api/v1/tokens')).body;
}

async function call(running, method, asked, body)
{
    const answer = await fetch_host({port: running.control, method, path: asked, token: fetch_host.OWNER_TOKEN, body: (body === undefined) ? undefined : JSON.stringify(body)});
    return {status: answer.status, body: JSON.parse(answer.body)};
}
