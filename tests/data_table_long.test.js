const assert = require('assert');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Rows 44 px tall, as a table takes them to be until it has measured one
const ROW_H = 44;

// A folder of ten thousand names had every one of them on the page, a hundred thousand elements:
// it took seconds to open, to leave and to tick a name in. A table that says how wide its rows
// may be has the ones near the view, and gaps as tall as the others
test('a long table has only the rows near the view on the page, and is as tall as all of them', async function () {
    const long = await html_of(10000, [{name: 'the longest name of them all'}]);
    assert.strictEqual(count_of(long, / data-row="/g), 60);
    assert.match(long, /<tr [^>]*data-row="0" aria-rowindex="2"/);
    assert.match(long, new RegExp(`<tr class="dt-gap" aria-hidden="true"><td colspan="1" style="height:${(10000 - 60)*ROW_H}px;"></td></tr>`));
    assert.match(long, /<table [^>]*aria-rowcount="10001"/, 'and says how many there are');
    assert.match(long, /<tr class="dt-widest" aria-hidden="true">.*the longest name of them all.*<\/tr>/, 'its columns are as wide as that one asks for');

    const short = await html_of(200, [{name: 'the longest name of them all'}]);
    assert.deepStrictEqual([count_of(short, / data-row="/g), /dt-gap|dt-widest|aria-row/.test(short)], [200, false], 'a table of 200 rows has them all');
    const whole = await html_of(300, null);
    assert.deepStrictEqual([count_of(whole, / data-row="/g), /dt-gap|dt-widest|aria-row/.test(whole)], [300, false], 'and so has one that says nothing of its widest');
});

// Wherever the page is scrolled to the view is full of rows, with a screen of them past its two
// ends, and the table is as tall as before: the scrollbar tells the truth and nothing jumps
test('wherever a long table is scrolled to, the rows in view are on the page', async function () {
    const table = await table_of(10000);
    const total = 10000*ROW_H;
    for (const top of [-300, 0, 990, 5000, 123456, total - 900, total - 10]) {
        table.view = {top, bottom: top + 900};
        const {from, to, above, below} = table.drawn;
        assert.strictEqual(above + (to - from)*ROW_H + below, total, `as tall as all its rows, scrolled to ${top}`);
        assert.ok((above <= Math.max(0, top - 1000)) && (total - below >= Math.min(total, top + 900 + 1000)), `full to a thousand px around ${top}: ${from} to ${to}`);
        assert.ok(to - from <= 120, `and few: ${to - from}`);
    }

    // The table is out of view, above it or below: its nearest rows are there to be scrolled to
    table.view = {top: -90000, bottom: -89000};
    assert.deepStrictEqual([table.drawn.from, table.drawn.to], [0, 20]);
    table.view = {top: total + 90000, bottom: total + 91000};
    assert.deepStrictEqual([table.drawn.from, table.drawn.to, table.drawn.below], [9980, 10000, 0]);

    // Rows that were on the page are as tall as they were there, names that wrap among them
    table.px_by_block.set(0, 1300);
    table.view = {top: 5000, bottom: 5900};
    assert.strictEqual(table.drawn.above, 1300 + 3*20*ROW_H);
});

// The rows drawn over the ones in view are rarely as tall as the gap that stood for them: the row
// that is looked at stays where it is on the screen, and so does the end of the page
test('rows drawn over the ones in view move nothing that is looked at', async function (t) {
    browser_stand_in(t);
    const table = await table_of(10000);
    const scroller = {scrollTop: 50000, scrollHeight: 440000, clientHeight: 800, overflow_y: 'auto', parentElement: null, getBoundingClientRect: () => ({top: 100, bottom: 900})};
    const row = {isConnected: true, top: 80, getBoundingClientRect: () => ({top: row.top, bottom: row.top + ROW_H})};
    const over = {getBoundingClientRect: () => ({top: 36, bottom: 80})};
    table.$el = {parentElement: scroller, clientWidth: 600};
    table.$refs = {body: {getBoundingClientRect: () => ({top: -49900}), querySelectorAll: () => [over, row]}};
    table.held = table.row_held();
    assert.deepStrictEqual([table.held.tr, table.held.top], [row, 80], 'the first row in view is held');
    row.top += 132;
    table.view_settle();
    assert.deepStrictEqual([scroller.scrollTop, table.held], [50132, null], 'and the page scrolled by as much as it was moved');

    // One that is gone from the list holds nothing
    table.held = {tr: {isConnected: false}, top: 80};
    table.view_settle();
    assert.strictEqual(scroller.scrollTop, 50132);

    // The end of the page, its last rows taller than they were taken to be: it is the end still
    table.held = {tr: null};
    scroller.scrollHeight = 441000;
    table.view_settle();
    assert.strictEqual(scroller.scrollTop, 441000);

    // The table's head in view: nothing over the rows changes, and nothing is held
    table.$refs = {body: {getBoundingClientRect: () => ({top: 140})}};
    assert.strictEqual(table.row_held(), null);
});

// The page scrolls on under a rectangle held at its edge, and the row it began on leaves the page
test('a rectangle over a long table ticks the rows that have left the page too', async function (t) {
    browser_stand_in(t);
    const table = await table_of(10000);
    table.view = {top: 20000, bottom: 20800};
    const {from, to} = table.drawn;
    const trs = Array.from({length: to - from}, (v, i) => ({dataset: {row: String(from + i)}, getBoundingClientRect: () => ({top: (from + i)*ROW_H - 20000, bottom: (from + i + 1)*ROW_H - 20000})}));
    table.$el = {getBoundingClientRect: () => ({left: 0, top: -20000})};
    table.$refs = {body: {getBoundingClientRect: () => ({left: 0, top: -20000, width: 600, height: 10000*ROW_H}), querySelectorAll: () => trs}};
    table.banding = {on: true, from_x: 300, from_y: 3*ROW_H + 5, from_row: 3, x: 320, y: 700, kept: ['row 1']};
    table.band_draw();
    const last = Math.floor((20000 + 700)/ROW_H);
    assert.ok(from > 3);
    assert.deepStrictEqual(table.said.at(-1), ['row 1'].concat(Array.from({length: last - 3 + 1}, (v, i) => `row ${3 + i}`)));
});

// While the columns are measured every name is on one line, so rows that wrap are shorter for that
// moment, and the browser scrolls after them: a tick deep in a long list on a phone threw it
// thousands of rows away
test('a table measured for its columns leaves the page where it was scrolled to', async function (t) {
    browser_stand_in(t);
    const fold_table = (await import(path.join(PUBLIC, 'fold_table.js'))).default;
    const scroller = {scrollTop: 60000, overflow_y: 'auto', parentElement: null};
    const cells = [200, 300].map(v => ({hidden: false, style: {}, getBoundingClientRect: () => ({width: v})}));
    const room = {parentElement: scroller, clientWidth: 600, querySelector: () => table};
    const table = {
        parentElement: room,
        display: 'table',
        offsetWidth: 500,
        style: {setProperty: function () {}},
        classList: {
            add: function () {
                scroller.scrollTop = 30725;
            },
            remove: function () {},
        },
        querySelector: () => ({children: cells, querySelectorAll: () => []}),
        querySelectorAll: () => [],
    };
    const vm = Object.assign(fold_table.data(), {$refs: {room}, order: []}, fold_table.methods);
    vm.measure();
    assert.deepStrictEqual([scroller.scrollTop, vm.span], [60000, 2]);
});

async function html_of(count, rows_widest)
{
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    return renderToString(createSSRApp(data_table, {columns: [{key: 'name', label: 'Name'}], rows: rows_of(count), row_key: 'name', rows_widest}));
}

// A long table as its own code sees it, with what it emits kept in said
async function table_of(count)
{
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    const vm = Object.assign(data_table.data(), {columns: [{key: 'name'}], rows: rows_of(count), row_key: 'name', rows_widest: [], selected: [], tickable: null, framed: false, limit: null, said: [], $nextTick: v => v()});
    data_table.beforeCreate.call(vm);
    for (const [key, method] of Object.entries(data_table.methods)) {
        vm[key] = method.bind(vm);
    }
    for (const [key, computed] of Object.entries(data_table.computed)) {
        Object.defineProperty(vm, key, {get: () => computed.call(vm)});
    }
    vm.$emit = function (name, keys) {
        vm.said.push(keys);
    };
    return vm;
}

function rows_of(count)
{
    return Array.from({length: count}, (v, i) => ({name: `row ${i}`}));
}

function count_of(text, pattern)
{
    return Array.from(text.matchAll(pattern)).length;
}

// What a page asks a browser for, here told by the elements themselves
function browser_stand_in(t)
{
    globalThis.window = {innerHeight: 1000};
    globalThis.document = {scrollingElement: null};
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow_y, display: element.display};
    };
    globalThis.requestAnimationFrame = function () {
        return 7;
    };
    globalThis.cancelAnimationFrame = function () {};
    t.after(function () {
        for (const name of ['window', 'document', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
            delete globalThis[name];
        }
    });
}
