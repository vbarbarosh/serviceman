const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const GROUPS = [
    {name: 'Reference', docs: [{at: 'reference/config', name: 'Config', says: 'Every field', md: 'docs/config.md'}]},
    {name: 'Modules', docs: [{at: 'modules/docker', name: 'Docker', says: 'Containers', md: 'modules/docker/README.md'}]},
];

// The book stands in every section's head and opens the section's own topic; where something is
// typed and not saved, in a tab of its own, and its words say so
test('the book opens the section\'s topic, in a tab of its own where something is not saved', async function () {
    const doc_link = (await import(path.join(PUBLIC, 'doc_link.js'))).default;
    const book = component_drive(doc_link, {topic: 'load-tests'});
    assert.deepStrictEqual([book.href, book.said], ['/docs/load-tests', 'Documentation: Load tests']);
    assert.match(doc_link.template, /^\n<a class="doc-link" :href="href" :title="said" :aria-label="said" :target="\(apart \? '_blank' : null\)"><svg /);
    const apart = component_drive(doc_link, {topic: 'config', apart: true});
    assert.strictEqual(apart.said, 'Documentation: Config, in a new tab: what you typed here is not saved yet');
});

test('Documentation lists the sections as Home does, then the longer docs', async function (t) {
    const {default: categories} = await import(path.join(PUBLIC, 'categories.js'));
    const pane = await pane_of(t, {'/api/v1/docs': [200, {groups: GROUPS}]});
    await pane.groups_load();
    assert.deepStrictEqual(pane.shelves.map(v => v.name), ['Sections', 'Reference', 'Modules']);
    assert.deepStrictEqual(pane.shelves[0].items.map(v => v.href), categories.filter(v => (v.key !== 'docs')).map(v => `/docs/${v.key}`), 'and not itself');
    assert.deepStrictEqual(pane.shelves[1].items.map(v => [v.href, v.name, v.says]), [['/docs/reference/config', 'Config', 'Every field']]);
});

// The one before stays until the next is in. A second press while the first is on its way: the
// first answer comes last, and is not drawn over the second's
test('a doc left before its answer came is not drawn', async function (t) {
    const answers = {};
    const pane = await pane_of(t, {
        '/api/v1/docs/tokens': [200, {at: 'tokens'}],
        '/api/v1/docs/secrets': new Promise(v => (answers.secrets = v)),
        '/api/v1/docs/map': [200, {at: 'map'}],
    });
    await pane.go('tokens');
    assert.deepStrictEqual(pane.doc, {at: 'tokens'});
    const slow = pane.go('secrets');
    assert.deepStrictEqual(pane.doc, {at: 'tokens'}, 'the one before, meanwhile');
    await pane.go('map');
    answers.secrets([200, {at: 'secrets'}]);
    await slow;
    assert.deepStrictEqual(pane.doc, {at: 'map'});
});

test('an address with no doc is lost, and serviceman away is said, not taken for it', async function (t) {
    const pane = await pane_of(t, {
        '/api/v1/docs/nothing': [404, {error: 'no doc is at nothing'}],
        '/api/v1/docs/reference/config': [500, {error: 'the disk is gone'}],
    });
    await pane.go('nothing');
    assert.deepStrictEqual([pane.lost, pane.trouble], [true, '']);
    await pane.go('tokens');
    assert.deepStrictEqual([pane.lost, pane.trouble], [false, 'serviceman is not answering']);
    await pane.go('reference/config');
    assert.deepStrictEqual([pane.lost, pane.trouble], [false, 'the disk is gone']);
});

// A doc's own list is Home's: the sections in their groups with a line between, then the others
test('a doc stands beside the list, and leads to its section', async function () {
    const {default: categories} = await import(path.join(PUBLIC, 'categories.js'));
    const doc_page = (await import(path.join(PUBLIC, 'doc_page.js'))).default;
    const items = categories.filter(v => (v.key !== 'docs')).map(v => ({at: v.key, name: v.name, says: v.says, icon: v.icon, group: v.group}));
    const longer = {at: 'reference/config', name: 'Config', says: 'Every field', icon: '', group: 'Reference'};
    const shelves = [{name: 'Sections', items}, {name: 'Reference', items: [longer]}];
    const topic = component_drive(doc_page, {doc: {at: 'tokens', name: 'Tokens', html: '', parts: []}, shelves});
    assert.deepStrictEqual(topic.groups.map(v => [v.name, v.is_said]), Array.from(new Set(items.map(v => v.group)), v => [v, false]).concat([['Reference', true]]));
    assert.deepStrictEqual(topic.groups.flatMap(v => v.items.map(vv => vv.at)), items.map(v => v.at).concat('reference/config'), 'each once');
    assert.strictEqual(topic.section.name, 'Tokens');
    const config = component_drive(doc_page, {doc: {at: 'reference/config', name: 'Config', html: '', parts: []}, shelves});
    assert.deepStrictEqual([config.section, config.item.says], [null, 'Every field'], 'a longer doc is no section\'s');
});

// The pane with serviceman's answers by path, [status, body] or a promise of one; one with no
// answer is a serviceman that does not. `go` opens a doc as its address does
async function pane_of(t, answers)
{
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const docs_pane = (await import(path.join(PUBLIC, 'docs_pane.js'))).default;
    const real = globalThis.fetch;
    t.after(function () {
        globalThis.fetch = real;
        page_under.back_to([]);
    });
    globalThis.fetch = async function (address) {
        if (answers[address] === undefined) {
            throw new TypeError('fetch failed');
        }
        const [status, body] = await answers[address];
        return {status, ok: (status === 200), json: async () => body};
    };
    page_under.back_to([]);
    const pane = component_drive(docs_pane, {});
    pane.listed = Promise.resolve();
    pane.go = async function (at) {
        page_under.back_to(at.split('/'));
        docs_pane.watch.at.handler.call(pane, pane.at, '');
        await pane.settled;
    };
    const load = pane.doc_load;
    pane.doc_load = function (at) {
        pane.settled = load(at);
        return pane.settled;
    };
    return pane;
}
