const assert = require('assert');
const component_live = require('./component_live');
const test = require('node:test');
const ui_import = require('./ui_import');

const SQL = {sql: true, item: 'row', Item: 'Row', fields_label: 'Columns', bytes: '"0x00FF"'};
const MONGO = {sql: false, item: 'document', Item: 'Document', fields_label: 'Fields'};

// A row's columns stand in their order, a number with its digits; a document as the shell writes
// it, which the filter takes back
test('a row\'s page is the whole of it, as its engine writes it', async function () {
    const row = await row_live({words: SQL, row: {step: 'id=7', id: {id: 7}, name: 'id = 7', item: {2: 'two', id: 7, total: {$numberDecimal: '2.50'}}, columns: ['id', 'total', '2']}});
    assert.strictEqual(row.vm.text, '{\n    "id": 7,\n    "total": 2.50,\n    "2": "two"\n}');
    const document = await row_live({words: MONGO, row: {step: '"mug"', id: 'mug', name: '"mug"', item: {_id: 'mug', made: {$date: '2026-11-01T11:00:00Z'}}, columns: null}});
    assert.strictEqual(document.vm.text, '{\n    _id: "mug",\n    made: ISODate(\'2026-11-01T11:00:00Z\')\n}');
});

// Delete is asked before it is done, and Cancel leaves the row as it was
test('a row is deleted by its key once it is asked, and the page told', async function (t) {
    const asks = api_mocked(t, () => [200, {id: {id: 7}, saved: []}]);
    const {vm, emitted} = await row_live({});
    vm.click_delete();
    assert.deepStrictEqual(vm.deleting, {busy: false, error: ''});
    vm.click_delete_no();
    assert.deepStrictEqual([vm.deleting, asks], [null, []]);

    vm.click_delete();
    await vm.click_delete_yes();
    assert.deepStrictEqual(asks, [['POST', '/b/documents/delete', {collection: 'orders', id: {id: 7}}]]);
    assert.deepStrictEqual(emitted, [['deleted', {id: {id: 7}, saved: []}]]);
});

test('a deletion refused is said where it was asked, and can be asked again', async function (t) {
    api_mocked(t, () => [400, {error: 'update or delete on table "orders" violates foreign key constraint'}]);
    const {vm, emitted} = await row_live({});
    vm.click_delete();
    await vm.click_delete_yes();
    assert.deepStrictEqual([vm.deleting, emitted], [{busy: false, error: 'update or delete on table "orders" violates foreign key constraint'}, []]);
});

// ‹ › put another row in the page's place: a question asked of the one before is not of it
test('a question asked of one row is not asked of the next', async function () {
    const {vm, props} = await row_live({});
    vm.click_delete();
    props.row = {step: 'id=8', id: {id: 8}, name: 'id = 8', item: {id: 8}, columns: ['id']};
    await settled();
    assert.strictEqual(vm.deleting, null);
});

// A new row starts from its table's columns, those the table fills itself left out and said
test('a new row starts with the columns its table does not fill itself', async function (t) {
    const asks = api_mocked(t, v => (v.startsWith('/b/document?') ? [200, {item: null, columns: ['id', 'name', 'placed', 'note'], key: ['id'], filled: ['id', 'placed']}] : [201, {id: {id: 8}, item: {id: 8}, saved: ['name']}]));
    const {vm, emitted} = await form_live({title: 'New row'});
    assert.deepStrictEqual([vm.text, vm.filled_said, vm.can_type], ['{\n    "name": null,\n    "note": null\n}', 'id, placed: their defaults', true]);
    vm.text = '{"name": "Ann"}';
    await vm.save();
    assert.deepStrictEqual(asks[1], ['POST', '/b/documents', {collection: 'orders', document: '{"name": "Ann"}'}]);
    assert.deepStrictEqual(emitted, [['done', {id: {id: 8}, item: {id: 8}, saved: ['name']}]]);

    vm.filled = ['id'];
    assert.strictEqual(vm.filled_said, 'id: its default');
    vm.filled = [];
    assert.strictEqual(vm.filled_said, 'The columns left out take their defaults');
});

// A MongoDB makes a document's _id, and a collection has no columns to start from
test('a new document starts empty, and asks nothing', async function (t) {
    const asks = api_mocked(t, () => assert.fail('nothing is asked'));
    const {vm} = await form_live({words: MONGO, title: 'New document'});
    assert.deepStrictEqual([vm.text, vm.lines.map(v => v.text), asks], ['{\n    \n}', ['A document in orders'], []]);
});

// An edit is held against the row as it was read, never as the list had it
test('a row edited is read again whole, and saved against what was read', async function (t) {
    const asks = api_mocked(t, v => (v.startsWith('/b/document?') ? [200, {item: {id: 7, status: 'paid', note: 'x'}, columns: ['id', 'status', 'note'], key: ['id'], filled: []}] : [200, {id: {id: 7}, saved: ['status']}]));
    const {vm, emitted} = await form_live({title: 'Edit id = 7', id: {id: 7}});
    const read = '{\n    "id": 7,\n    "status": "paid",\n    "note": "x"\n}';
    assert.deepStrictEqual([asks[0], vm.text], [['GET', '/b/document?collection=orders&id=%7B%22id%22%3A7%7D', undefined], read]);
    vm.text = '{"id": 7, "status": "sent", "note": "x"}';
    await vm.save();
    assert.deepStrictEqual(asks[1], ['POST', '/b/documents/replace', {collection: 'orders', id: {id: 7}, document: '{"id": 7, "status": "sent", "note": "x"}', was: read}]);
    assert.deepStrictEqual(emitted, [['done', {id: {id: 7}, saved: ['status']}]]);
});

// Another hand's change: nothing is saved over it, what was typed stays, and the row can be read
// as it is now, which takes its place
test('an edit another hand was before says so, keeps the text, and can start again', async function (t) {
    const held = {status: 'paid'};
    api_mocked(t, v => (v.startsWith('/b/document?') ? [200, {item: {id: 7, status: held.status}, columns: ['id', 'status'], key: ['id'], filled: []}] : [409, {error: 'it changed since it was read, by another hand: status is "sent" now', changed: ['status'], item: {}}]));
    const {vm, emitted} = await form_live({title: 'Edit id = 7', id: {id: 7}});
    assert.strictEqual(vm.can_read_again, false);
    vm.text = '{"id": 7, "status": "lost"}';
    held.status = 'sent';
    await vm.save();
    assert.deepStrictEqual([vm.error, vm.text, vm.can_read_again, vm.busy, emitted], ['it changed since it was read, by another hand: status is "sent" now', '{"id": 7, "status": "lost"}', true, false, []]);
    await vm.read();
    assert.deepStrictEqual([vm.error, vm.text, vm.can_read_again], ['', '{\n    "id": 7,\n    "status": "sent"\n}', false]);
});

test('a row gone, or not read, is said in its form, which saves nothing', async function (t) {
    const asks = api_mocked(t, () => [200, {item: null, columns: ['id'], key: ['id'], filled: []}]);
    const {vm} = await form_live({title: 'Edit id = 7', id: {id: 7}});
    assert.deepStrictEqual([vm.error, vm.text, vm.can_type, vm.can_read_again], ['It is not there any more: deleted, or its key changed, since it was read.', null, false, true]);
    await vm.save();
    assert.strictEqual(asks.length, 1, 'nothing to save');
});

async function row_live(props)
{
    const row = {step: 'id=7', id: {id: 7}, name: 'id = 7', item: {id: 7, status: 'paid'}, columns: ['id', 'status']};
    return component_live(await ui_import('data_row.js'), Object.assign({base: '/b', offline: false, collection: 'orders', words: SQL, row, line: 'orders · 7 of 9', changeable: true}, props));
}

async function form_live(props)
{
    const out = component_live(await ui_import('data_row_form.js'), Object.assign({base: '/b', collection: 'orders', words: SQL}, props));
    await settled();
    return out;
}

// The module's API, `answered` for each address asked: [status, body]. What was asked is kept in
// order: [method, address, body]
function api_mocked(t, answered)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        out.push([options.method, address, (options.body === undefined) ? undefined : JSON.parse(options.body)]);
        const [status, body] = answered(address);
        return {ok: (status < 400), status, json: async () => body};
    });
    return out;
}

// What was asked is answered, and the component has it
async function settled()
{
    for (let i = 0; i < 4; ++i) {
        await new Promise(v => setImmediate(v));
    }
}
