const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');
const {Comment, h} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const COLUMNS = [{key: 'name', label: 'Name'}, {key: 'machine', label: 'Machine'}, {key: 'said', label: 'Said', hide: v => (v.said === '')}, {key: 'state', label: 'State', phone: 'state'}];
const ROWS = [{name: 'loki', machine: 'vps1', said: '', state: 'listening'}, {name: 'new', machine: 'laptop', said: 'set aside', state: 'off'}];

test.beforeEach(async function () {
    const page_under = await page_under_of();
    page_under.names = {};
    page_under.moved = {};
    page_under.back_to([]);
    page_under.trouble = '';
});

// A click on a row goes a level in, to the thing's own page: its name over its state, a line for
// each column that says something, and what can be done with it. The list waits behind it
test('a row opens the page of its thing, all its columns on it', async function () {
    const page_under = await page_under_of();
    const table = await table_drive({rows: ROWS});
    assert.strictEqual(table.row_now, null, 'the list, until a row is clicked');
    table.row_click(ROWS[0], {target: {closest: () => null}});
    assert.deepStrictEqual(page_under.at, ['loki']);
    assert.strictEqual(table.row_now, ROWS[0]);
    assert.strictEqual(table.name_said(ROWS[0]), 'loki');
    assert.strictEqual(table.state_of(ROWS[0]).key, 'state', 'said beside its name');
    assert.deepStrictEqual(table.columns_page.map(v => v.label), ['Machine'], 'Said has nothing to say of it');

    // A link or a button in the row is its own
    page_under.back_to([]);
    table.row_click(ROWS[0], {target: {closest: () => ({})}});
    assert.deepStrictEqual(page_under.at, []);
});

// /forwards/new is the form of a new one, so a forward called new has an address of its own
test('a thing called new is opened, never taken for the form of a new one', async function () {
    const page_under = await page_under_of();
    const table = await table_drive({rows: ROWS});
    table.row_open(ROWS[1]);
    assert.deepStrictEqual(page_under.at, ['~new']);
    assert.strictEqual(table.row_now, ROWS[1]);
    page_under.back_to(['new']);
    assert.strictEqual(table.key_now, null);
    assert.strictEqual(table.row_now, null);
});

// The find box and the chips leave some of the rows: the page is of any of them all, and a
// letter typed before never takes it away
test('the page of a thing the find box leaves out is open all the same', async function () {
    const page_under = await page_under_of();
    page_under.back_to(['loki']);
    const table = await table_drive({rows: [], rows_all: ROWS});
    assert.strictEqual(table.row_now, ROWS[0]);
    assert.strictEqual(table.missing, null);
});

// Two lists on one page, a machine's ports and its rules: each has what is open under its word
test('a list among others on its page has only what is under its own word', async function () {
    const page_under = await page_under_of();
    page_under.back_to(['rules', 'loki']);
    const ports = await table_drive({rows: ROWS, under: ['ports']});
    const rules = await table_drive({rows: ROWS, under: ['rules']});
    assert.strictEqual(ports.row_now, null);
    assert.strictEqual(ports.missing, null, 'not a thing of this one that is missing');
    assert.strictEqual(rules.row_now, ROWS[0]);
    assert.deepStrictEqual(ports.at_of(ROWS[1]), ['ports', '~new']);
});

// A link to a thing that went says so, but never before the list was read; one that could not
// be read says why, in place of "reading…" for ever
test('a thing not on its list is said once the list is read, and a list not read says why', async function () {
    const page_under = await page_under_of();
    page_under.back_to(['tempo']);
    const reading = await table_drive({rows: [], known: false});
    assert.deepStrictEqual([reading.missing, reading.unread], [null, '']);
    const failed = await table_drive({rows: [], known: false, note: 'vps1 is offline', note_bad: true});
    assert.deepStrictEqual([failed.missing, failed.unread], [null, 'vps1 is offline']);
    const read = await table_drive({rows: ROWS});
    assert.deepStrictEqual([read.missing, read.unread], ['tempo', '']);
    await missing_seen(read);
    assert.strictEqual(page_under.lost, true);
    assert.deepStrictEqual(page_under.at, ['tempo'], 'the address stays, for the list may have it again');
});

// /boards/new typed by hand: a board is made by its button, and no form stands at that address
test('a form its page does not have is not there, and one it has is', async function () {
    const page_under = await page_under_of();
    page_under.back_to(['new']);
    const boards = await table_drive({rows: ROWS});
    assert.strictEqual(boards.missing, 'new', 'no form named itself: said in place of "reading…" for ever');
    page_under.name_set(['new'], 'New forward');
    assert.strictEqual(boards.missing, null);

    // Not before the list is read: the form may be waiting for it too
    page_under.name_drop(['new']);
    const unread = await table_drive({rows: [], known: false});
    assert.strictEqual(unread.missing, null);

    // Another list's form is no business of this one
    page_under.back_to(['folders', 'new']);
    const days = await table_drive({rows: ROWS, under: ['days']});
    assert.strictEqual(days.missing, null);
});

// Forgotten on its own page: the list takes its place, with no word that it is gone
test('a thing removed on its page gives way to its list', async function () {
    const page_under = await page_under_of();
    const table = await table_drive({rows: ROWS});
    table.row_open(ROWS[0]);
    let forgotten = 0;
    table.ask(ROWS[0], 'Forget loki?', 'Forget it', function () {
        forgotten += 1;
    });
    assert.ok(table.asking_of(ROWS[0]));
    table.ask_yes();
    assert.strictEqual(forgotten, 1);
    table.rows = [ROWS[1]];
    await missing_seen(table);
    assert.deepStrictEqual({at: page_under.at, lost: page_under.lost, replaces: page_under.replaces}, {at: [], lost: false, replaces: true});
});

// A compose project's row opens no page, so what it can do has no other place on a narrow screen
test('actions with no room for a column of their own are behind a ⋯ at the row\'s end', async function () {
    const acts = {loki: [h('button', 'Update')], new: [h(Comment)]};
    const slots = {actions: v => acts[v.row.name]};
    const table = await table_drive({rows: ROWS, opens: () => false, $slots: slots});
    assert.deepStrictEqual([table.menu_shown([]), table.menu_shown(['machine'])], [false, false], 'they fit');
    assert.strictEqual(table.menu_shown(['actions', 'machine']), true);
    assert.deepStrictEqual(ROWS.map(v => table.menu_of(v)), [true, false], 'a row that can do nothing has no empty menu');
    assert.strictEqual(table.span_of([]), 5, 'four columns and the actions');
    assert.strictEqual(table.span_of(['actions', 'machine']), 4, 'three columns and the ⋯');

    // One with a page has Open in it at least
    const opens = await table_drive({rows: ROWS, $slots: slots});
    assert.deepStrictEqual(ROWS.map(v => opens.menu_of(v)), [true, true]);

    // A framed card's rows end in it at any width, and a table with no actions never
    const framed = await table_drive({rows: ROWS, framed: true, $slots: slots});
    assert.strictEqual(framed.menu_shown([]), true);
    const bare = await table_drive({rows: ROWS, $slots: {}});
    assert.strictEqual(bare.menu_shown(['machine']), false);
});

async function page_under_of()
{
    return (await import(path.join(PUBLIC, 'page_under.js'))).default;
}

async function table_drive(props)
{
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    return component_drive(data_table, Object.assign({columns: COLUMNS, row_key: 'name', under: []}, props));
}

// What vue does once the rows it is given have changed
async function missing_seen(table)
{
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    data_table.watch.missing.handler.call(table, table.missing, null);
}
