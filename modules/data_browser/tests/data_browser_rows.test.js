const assert = require('assert');
const component_live = require('./component_live');
const test = require('node:test');
const ui_import = require('./ui_import');

const TABLES = [
    {name: 'orders', type: 'table', count: 60, estimated: false, bytes: 1, indexes: 1, key: ['id']},
    {name: 'log_lines', type: 'table', count: 60, estimated: false, bytes: 1, indexes: 0, key: null},
    {name: 'paid', type: 'view', count: null, bytes: null, indexes: null},
];
const COLLECTIONS = [{name: 'items', type: 'collection', count: 60, bytes: 1, indexes: 1}];

test.beforeEach(async function () {
    const page_under = await page_under_of();
    page_under.names = {};
    page_under.moved = {};
    page_under.back_to([]);
    page_under.trouble = '';
});

// The user's own story: a click goes a level in, at an address of the row's key, and Back finds
// the list as it was left, nothing of it read again
test('a click on a row opens its page at its key, and Back is the list as it was', async function (t) {
    const page_under = await page_under_of();
    const asks = api_mocked(t, {});
    const {vm} = await browser_live(t, {collection: 'orders'});
    const page = vm.page;
    asks.length = 0;
    vm.click_row(1);
    await settled();
    assert.deepStrictEqual([page_under.at, page_under.name_of(['id=2']), vm.row.item], [['id=2'], 'id = 2', page.items[1]]);
    assert.deepStrictEqual([vm.row_line, vm.row_beside, vm.row_changeable], ['orders · 2 of 60', {before: true, after: true}, true]);
    page_under.back_to([]);
    await settled();
    assert.deepStrictEqual([vm.row, vm.page === page, asks], [null, true, []]);
});

// ‹ › go along the page, each in the other's place in the address, so Back leads out at once
test('the row beside it takes its place, to the ends of the page', async function (t) {
    const page_under = await page_under_of();
    api_mocked(t, {});
    const {vm} = await browser_live(t, {collection: 'orders'});
    vm.click_row(48);
    await settled();
    vm.row_go(1);
    await settled();
    assert.deepStrictEqual([page_under.at, page_under.replaces, vm.row.name, vm.row_beside], [['id=50'], true, 'id = 50', {before: true, after: false}]);
});

// A reload, or a link somebody was sent: the row is read by its key, whether the page of the list
// has it or not, and as it is now
test('a row\'s address opens it again, read by its key', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['id=58']);
    const asks = api_mocked(t, {});
    const {vm} = await browser_live(t, {collection: 'orders'});
    assert.deepStrictEqual(asks.filter(v => v.includes('/document?')), ['GET /b/document?collection=orders&id=%7B%22id%22%3A58%7D']);
    assert.deepStrictEqual([vm.row.id, vm.row.item, vm.row_changeable, vm.row_line, vm.row_beside], [{id: 58}, {id: 58, status: 'paid'}, true, 'orders', null]);
    assert.deepStrictEqual([page_under.lost, page_under.trouble], [false, '']);
});

test('an address of a row that is not there says so, and one not read says why', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['id=99']);
    const gone = {'id=99': [200, {item: null, columns: ['id', 'status'], key: ['id'], filled: []}]};
    const asks = api_mocked(t, gone);
    await browser_live(t, {collection: 'orders'});
    assert.strictEqual(page_under.lost, true);

    page_under.back_to(['nonsense']);
    asks.length = 0;
    await settled();
    assert.deepStrictEqual([page_under.lost, asks], [true, []], 'a step that is no key is asked of nobody');

    gone['id=99'] = [502, {error: 'vps1 is not connected'}];
    page_under.back_to(['id=99']);
    await settled();
    assert.deepStrictEqual([page_under.lost, page_under.trouble], [false, 'vps1 is not connected']);
});

// A view's rows, a query's, a keyless table's: no key finds one again, so its address is its
// place, and what it held is kept while the page is
test('a row with no key is at its place, for Back and Forward, and not after a reload', async function (t) {
    const page_under = await page_under_of();
    api_mocked(t, {});
    const {vm, close} = await browser_live(t, {collection: 'paid'});
    vm.click_row(2);
    await settled();
    assert.deepStrictEqual([page_under.at, vm.row.name, vm.row_changeable, vm.row_note], [['row-3'], 'Row 3', false, '']);
    const first = vm.row;

    // Another query's third row is another row, with an address of its own
    page_under.back_to([]);
    vm.mode = 'aggregate';
    vm.pipeline = 'SELECT status, COUNT(*) FROM orders GROUP BY status';
    vm.find();
    await settled();
    vm.click_row(2);
    await settled();
    assert.deepStrictEqual([page_under.at, vm.row_line], [['row-3-2'], 'the query\'s · 3 of many']);
    page_under.back_to(['row-3']);
    await settled();
    assert.strictEqual(vm.row, first);

    close();
    const reloaded = await browser_live(t, {collection: 'paid'});
    assert.deepStrictEqual([reloaded.vm.row, page_under.trouble], [null, 'This row has no key to be found by again after a reload: open it from the list.']);
});

// The list may show some of its columns alone: the page is of the whole row, but for one shown
// without its key, which says why it cannot be changed
test('a row the list shows in part is read whole, when its key is there', async function (t) {
    const page_under = await page_under_of();
    const asks = api_mocked(t, {});
    const {vm} = await browser_live(t, {collection: 'orders'});
    vm.fields = 'id';
    vm.find();
    await settled();
    vm.click_row(0);
    await settled();
    assert.deepStrictEqual([asks.at(-1), vm.row.item, vm.row_line], ['GET /b/document?collection=orders&id=%7B%22id%22%3A1%7D', {id: 1, status: 'paid'}, 'orders · 1 of 60']);

    page_under.back_to([]);
    vm.fields = 'status';
    vm.find();
    await settled();
    vm.click_row(0);
    await settled();
    assert.deepStrictEqual([page_under.at, vm.row_changeable, vm.row_note], [['row-1'], false, 'Edit and Delete find a row by its key, id: show it among the columns to change this one.']);
});

test('a row deleted or added leaves the list in its place, read again, saying so', async function (t) {
    const page_under = await page_under_of();
    const asks = api_mocked(t, {});
    const {vm} = await browser_live(t, {collection: 'orders'});
    vm.click_row(1);
    await settled();
    asks.length = 0;
    vm.row_deleted({id: {id: 2}, item: null, saved: []});
    await settled();
    assert.deepStrictEqual([page_under.at, page_under.replaces, vm.said, vm.row], [[], true, 'Deleted id = 2', null]);
    assert.deepStrictEqual(asks.map(v => v.split('?')[0]), ['GET /b/collections', 'GET /b/documents']);

    vm.click_add();
    assert.deepStrictEqual([page_under.at, page_under.name_of(['new']), vm.said], [['new'], 'New row', '']);
    vm.row_added({id: {id: 61}, item: {id: 61}, saved: ['status']});
    await settled();
    assert.deepStrictEqual([page_under.at, vm.said], [[], 'Added id = 61']);
});

test('a row saved is on its page again as it is now', async function (t) {
    const page_under = await page_under_of();
    const held = {};
    const asks = api_mocked(t, held);
    const {vm} = await browser_live(t, {collection: 'orders'});
    vm.click_row(1);
    await settled();
    vm.click_edit();
    assert.deepStrictEqual(page_under.at, ['id=2', 'edit']);
    held['id=2'] = [200, {item: {id: 2, status: 'sent'}, columns: ['id', 'status'], key: ['id'], filled: []}];
    asks.length = 0;
    page_under.name_set(['id=2'], 'id = 2');
    vm.row_saved({id: {id: 2}, item: {id: 2, status: 'sent'}, saved: ['status']});
    await settled();
    assert.deepStrictEqual([page_under.at, vm.said, vm.row.item.status], [['id=2'], 'Saved id = 2: status', 'sent']);
});

// Its key is its address: changed, the page is at the new one, and a Back to the old one, or a
// link to it kept in the history, leads there
test('a row whose key was changed is at its new address, and the old one leads to it', async function (t) {
    const page_under = await page_under_of();
    const held = {'id=70': [200, {item: {id: 70, status: 'paid'}, columns: ['id', 'status'], key: ['id'], filled: []}]};
    api_mocked(t, held);
    const {vm} = await browser_live(t, {collection: 'orders'});
    vm.click_row(1);
    await settled();
    page_under.name_set(['id=2'], 'id = 2');
    vm.click_edit();
    vm.row_saved({id: {id: 70}, item: {id: 70}, saved: ['id']});
    await settled();
    assert.deepStrictEqual([page_under.at, vm.row.name, vm.said], [['id=70'], 'id = 70', 'Saved id = 70: id']);
    page_under.back_to(['id=2']);
    await settled();
    assert.deepStrictEqual([page_under.at, page_under.replaces], [['id=70'], true]);
});

// The shell's words are the address, and a value to the server, never a part of a query
test('a document\'s page is at its _id as the shell writes it', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['{$ne: null}']);
    const asks = api_mocked(t, {'{$ne: null}': [200, {item: null}]});
    const {vm} = await browser_live(t, {engine: 'mongodb', collection: 'items'});
    assert.deepStrictEqual([asks.filter(v => v.includes('/document?')), page_under.lost], [['GET /b/document?collection=items&id=%7B%24ne%3A+null%7D'], true]);

    page_under.back_to([]);
    await settled();
    vm.click_row(0);
    await settled();
    assert.deepStrictEqual([page_under.at, vm.row.name, vm.row_changeable], [['ObjectId(\'6b08111da665b663b25ba166\')'], 'ObjectId(\'6b08111da665b663b25ba166\')', true]);
});

// Edit and + Row by their addresses, where there are none: the page says why, and never for a
// moment while the tables are still being read
test('a form of a row that is only read says why in its place', async function (t) {
    const page_under = await page_under_of();
    api_mocked(t, {});
    page_under.back_to(['new']);
    const view = await browser_live(t, {collection: 'paid'});
    assert.strictEqual(page_under.trouble, 'A view\'s rows are found by its query: they are changed in the tables it reads.');
    view.close();
    assert.strictEqual(page_under.trouble, '', 'gone with its page');

    page_under.back_to(['row-3', 'edit']);
    const keyless = await browser_live(t, {collection: 'log_lines'});
    assert.match(page_under.trouble, /^This row has no key to be found by again/);
    keyless.close();

    page_under.back_to(['new']);
    const none = await browser_live(t, {collection: 'gone'});
    assert.strictEqual(page_under.trouble, 'There is no table "gone" here.');
    none.props.collection = 'orders';
    await settled();
    assert.strictEqual(page_under.trouble, '', 'a table with a key has the form');
});

test('its machine away, a row by its address waits for it, and is read when it is back', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['id=2']);
    const asks = api_mocked(t, {});
    const {vm, props} = await browser_live(t, {collection: 'orders', offline: true});
    assert.deepStrictEqual([asks, page_under.trouble], [[], 'Its machine is offline: the data is read again when it is back.']);
    props.offline = false;
    await settled();
    assert.deepStrictEqual([page_under.trouble, vm.row.name], ['', 'id = 2']);
});

async function page_under_of()
{
    return ui_import('../../page_under.js');
}

// The component on its page until the test ends, everything it asks when it opens answered
async function browser_live(t, props)
{
    storage_kept(t);
    const out = component_live(await ui_import('data_browser.js'), Object.assign({base: '/b', engine: 'postgresql'}, props));
    t.after(out.close);
    await settled();
    return out;
}

// The module's API: 60 rows of a table, or documents of a collection, one with an _id of
// MongoDB's own; `held` is what it answers of one by its address, [status, body]. What was asked
// is kept, in order: 'GET /b/collections'
function api_mocked(t, held)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        out.push(`${options.method || 'GET'} ${address}`);
        const asked = new URL(address, 'http://page');
        const query = asked.searchParams;
        const [status, body] = answer_of(asked.pathname.slice('/b'.length), query, held);
        return {ok: (status < 400), status, json: async () => body};
    });
    return out;
}

function answer_of(door, query, held)
{
    const is_mongo = (query.get('collection') === 'items');
    if (door === '') {
        return [200, {engine: 'postgresql', database: 'shop'}];
    }
    if (door === '/collections') {
        return [200, {items: TABLES.concat(COLLECTIONS).map(v => Object.assign({}, v))}];
    }
    if (door === '/document') {
        const id = is_mongo ? query.get('id') : JSON.parse(query.get('id'));
        const answered = held[is_mongo ? id : `id=${id.id}`];
        return (answered === undefined) ? [200, {item: {id: id.id, status: 'paid'}, columns: ['id', 'status'], key: ['id'], filled: []}] : answered;
    }
    const skip = Number(query.get('skip'));
    const limit = Number(query.get('limit'));
    const items = [];
    for (let i = skip; i < Math.min(60, skip + limit); ++i) {
        items.push(is_mongo ? {_id: (i === 0) ? {$oid: '6b08111da665b663b25ba166'} : i} : row_of(i + 1, query.get('fields')));
    }
    if (is_mongo) {
        return [200, {items, count: 60, skip, limit, took_ms: 1, cut: false}];
    }
    return [200, {items, columns: Object.keys(items[0]), count: (door === '/aggregate') ? null : 60, more: ((skip + items.length) < 60), skip, limit, took_ms: 1, cut: false}];
}

function row_of(id, fields)
{
    const row = {id, status: 'paid'};
    return fields ? {[fields]: row[fields]} : row;
}

// This browser's storage, for the test alone: the last queries are kept in it
function storage_kept(t)
{
    if (globalThis.localStorage !== undefined) {
        return;
    }
    const kept = new Map();
    Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {getItem: v => (kept.has(v) ? kept.get(v) : null), setItem: (name, value) => kept.set(name, String(value)), removeItem: v => kept.delete(v)}});
    t.after(function () {
        delete globalThis.localStorage;
    });
}

// What was asked is answered, and what is drawn after it asked and answered in its turn
async function settled()
{
    for (let i = 0; i < 6; ++i) {
        await new Promise(v => setImmediate(v));
    }
}
