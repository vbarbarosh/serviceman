const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

test.beforeEach(async function () {
    const page_under = await page_under_of();
    page_under.names = {};
    page_under.moved = {};
    page_under.back_to([]);
});

// A form done with, or a thing removed on its page: its list, and Back goes on out from there,
// not into the form again (replaces)
test('a form left goes back to its list, and out of the way of Back', async function () {
    const page_under = await page_under_of();
    page_under.open(['new'], 'New token');
    assert.deepStrictEqual([page_under.at, page_under.name_of(['new']), page_under.replaces], [['new'], 'New token', false]);
    page_under.leave();
    assert.deepStrictEqual([page_under.at, page_under.replaces], [[], true]);
    page_under.leave();
    assert.deepStrictEqual(page_under.at, [], 'left twice, still the list');
});

// A folder's machine: out of it is the folder, whose name is in the crumbs; a machine's port is
// under the word of its list, which is no page, so out of it is the whole Firewall
test('out of a page is the one before it that has a name, never the word of a list', async function () {
    const page_under = await page_under_of();
    page_under.open(['media'], 'media');
    page_under.open(['media', 'laptop'], 'Laptop');
    page_under.leave();
    assert.deepStrictEqual(page_under.at, ['media']);
    page_under.open(['ports', '22-tcp'], '22/tcp');
    page_under.leave();
    assert.deepStrictEqual(page_under.at, []);
});

// Renamed on its own page: the page stays, at the new address, once its list has the new name;
// a Back to the old address leads to the new one too, with what was open under it
test('a thing renamed on its page keeps its page, and its old address leads to it', async function () {
    const page_under = await page_under_of();
    page_under.open(['apps'], 'apps');
    page_under.rename('home');
    assert.deepStrictEqual(page_under.at, ['apps'], 'until its list says so');
    page_under.miss(['apps']);
    assert.deepStrictEqual([page_under.at, page_under.lost, page_under.replaces], [['home'], false, true]);

    page_under.back_to(['apps', 'laptop']);
    page_under.miss(['apps']);
    assert.deepStrictEqual(page_under.at, ['home', 'laptop']);

    // Named back: neither address points at the other for ever
    page_under.back_to(['home']);
    page_under.rename('apps');
    page_under.miss(['home']);
    assert.deepStrictEqual(page_under.at, ['apps']);
    page_under.miss(['apps']);
    assert.deepStrictEqual([page_under.at, page_under.lost], [['apps'], true]);
});

test('an address of nothing is lost, and the next page opened is not', async function () {
    const page_under = await page_under_of();
    page_under.back_to(['none-such']);
    page_under.miss(['none-such']);
    assert.strictEqual(page_under.lost, true);
    page_under.open(['loki'], 'loki');
    assert.strictEqual(page_under.lost, false);
});

// Every step that could be taken for the form of a new one is moved by one ~, so no two things
// share an address
test('a thing called new has an address that is not the form\'s', async function () {
    const page_under = await page_under_of();
    const names = ['new', '~new', '~~new', 'news', 'New', '~', 231];
    assert.deepStrictEqual(names.map(v => page_under.step_of(v)), ['~new', '~~new', '~~~new', 'news', 'New', '~', '231']);
});

// A name with a / or a % in it is one step, not two
test('a name of any signs is one step', async function () {
    const page_under = await page_under_of();
    page_under.open(['a/b'], 'one');
    page_under.open(['a', 'b'], 'two');
    assert.strictEqual(page_under.name_of(['a/b']), 'one');
    assert.strictEqual(page_under.name_of(['a', 'b']), 'two');
    assert.strictEqual(page_under.is_open(['a/b']), false);
    assert.strictEqual(page_under.holds(['a']), true);
});

async function page_under_of()
{
    return (await import(path.join(PUBLIC, 'page_under.js'))).default;
}
