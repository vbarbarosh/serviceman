const assert = require('assert');
const component_drive = require('../../../tests/component_drive');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');

const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = url.pathToFileURL(path.join(__dirname, '..', 'ui')).href;
const MACHINES = [{name: 'vps1', title: 'vps1', base: '/api/v1/remotes/vps1/volumes', offline: false, user: 'user'}];

// The module imports the host's parts from its own base, '../../items_view.js', which a browser
// reads at the page's root: here, from serviceman's page
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(UI)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        return next(specifier, context);
    },
});

test('a size the remote refused comes back in its box, with what was said', async function (t) {
    const {page, item, focused} = await volumes_of();
    const asked = answers_given(t, [[409, {error: 'only 31 GB free'}], [200, {size: 40}]]);
    await page.grow_show(item);
    assert.deepStrictEqual([page.grow_key, focused], ['vps1/notes', ['size']]);

    page.grow_size = '400G';
    const growing = page.grow(item);
    assert.deepStrictEqual([page.grow_key, page.pending['vps1/notes']], [null, 'growing to 400G…'], 'its form is away while the remote works');
    await growing;
    assert.deepStrictEqual([page.grow_key, page.grow_size, page.said['vps1/notes'].error], ['vps1/notes', '400G', 'only 31 GB free']);

    page.grow_size = '40G';
    await page.grow(item);
    assert.deepStrictEqual([page.grow_key, page.said['vps1/notes'], page.items[0].size], [null, undefined, 40]);
    assert.deepStrictEqual(asked, [['/api/v1/remotes/vps1/volumes/notes/grow', {size: '400G'}], ['/api/v1/remotes/vps1/volumes/notes/grow', {size: '40G'}]]);
});

test('a refused passphrase comes back hidden or shown as it was, and Cancel forgets it', async function (t) {
    const {page, item, focused} = await volumes_of();
    const asked = answers_given(t, [[403, {error: 'not its passphrase'}], [200, {state: 'open'}]]);
    await page.open_show(item);
    assert.deepStrictEqual([page.open_key, page.open_shown, focused], ['vps1/notes', false, ['passphrase']]);
    Object.assign(page, {open_passphrase: 'one two thre', open_shown: true});
    const opening = page.open_volume(item);
    assert.deepStrictEqual([page.open_key, page.open_passphrase], [null, ''], 'not kept on the page while it is asked');
    await opening;
    assert.deepStrictEqual([page.open_key, page.open_passphrase, page.open_shown], ['vps1/notes', 'one two thre', true]);
    page.open_hide();
    assert.deepStrictEqual([page.open_key, page.open_passphrase], [null, '']);

    await page.open_show(item);
    assert.strictEqual(page.open_shown, false, 'asked anew, it is hidden');
    page.open_passphrase = 'one two three';
    await page.open_volume(item);
    assert.deepStrictEqual([page.open_key, page.items[0].state], [null, 'open']);
    assert.deepStrictEqual(asked.map(v => v[1]), [{key: 'one two thre'}, {key: 'one two three'}]);
});

test('a refusal leaves the form of another volume, opened meanwhile, alone', async function (t) {
    const {page, item} = await volumes_of();
    answers_given(t, [[409, {error: 'no'}]]);
    await page.grow_show(item);
    page.grow_size = '40G';
    const growing = page.grow(item);
    await page.grow_show(page.items[1]);
    page.grow_size = '9G';
    await growing;
    assert.deepStrictEqual([page.grow_key, page.grow_size, page.said['vps1/notes'].error], ['vps1/letters', '9G', 'no']);
});

// Its rows went, the page said "No encrypted volumes", and a moment later they were back
test('a remote that goes away keeps its volumes in the list, with nothing to press', async function (t) {
    const {page} = await volumes_of();
    const {items} = page;
    const asked = answers_given(t, [[200, {items: [{name: 'notes', state: 'open'}]}]]);
    page.machines = MACHINES.map(v => Object.assign({}, v, {offline: true}));
    await page.read();
    assert.deepStrictEqual(page.items.map(v => [v.key, v.offline]), items.map(v => [v.key, true]));
    assert.deepStrictEqual([page.notes.map(v => v.text), asked], [['offline'], []]);

    page.machines = MACHINES;
    await page.read();
    assert.deepStrictEqual(page.items.map(v => [v.key, v.offline]), [['vps1/notes', false]], 'back, it says them anew');
});

// The list of a remote's two volumes, nothing asked of it yet; `focused` has each box the keys
// were given to, in order
async function volumes_of()
{
    const volumes = (await import(path.join(__dirname, '..', 'ui', 'volumes.js'))).default;
    const page = component_drive(volumes, {machines: MACHINES});
    const focused = [];
    page.$nextTick = async function () {};
    page.$refs = {size: {focus: () => focused.push('size')}, passphrase: {focus: () => focused.push('passphrase')}};
    page.items = ['notes', 'letters'].map(v => page.item_of(MACHINES[0], {name: v, state: 'closed', passphrase: true, size: 20}));
    return {page, item: page.items[0], focused};
}

// What the remote answers to each call, [status, body], in the place of fetch till the test
// ends; what was asked is the array given back, [url, body] each, in order, body null for a read
function answers_given(t, answers)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (asked, options) {
        out.push([asked, (options.body === undefined) ? null : JSON.parse(options.body)]);
        const [status, body] = answers.shift();
        return new Response(JSON.stringify(body), {status});
    });
    return out;
}
