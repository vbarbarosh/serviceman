const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// On a monitor 5000 px wide a machine's name stood at one end of its row and its buttons at the
// other, a metre apart: the browser gives a table's spare room to its columns
test('in a room wider than its columns a row\'s cells stay together, the room left after the last', async function (t) {
    const {widths, table} = await measured(t, {least: [50, 80, 120], whole: [50, 80, 120], room: 5000});
    assert.deepStrictEqual(widths, ['78px', '108px', '']);
    assert.deepStrictEqual([table.rest, table.is_set], ['4666px', true]);
});

test('a name cut with … has the spare room before any gap does', async function (t) {
    const {widths, table} = await measured(t, {least: [100, 60, 40], whole: [400, 60, 40], room: 350});
    assert.deepStrictEqual(widths, ['250px', '60px', '']);
    assert.strictEqual(table.rest, '0px');
});

test('a table wider than its room is left to the browser', async function (t) {
    const {widths, table} = await measured(t, {least: [300, 300], whole: [300, 300], room: 500});
    assert.deepStrictEqual([widths, table.is_set], [['', ''], false]);
});

// On a phone a row is a card, a line for each cell: a width kept from a wide window would hold them
test('on a phone no column has a width of its own', async function (t) {
    const {widths, table} = await measured(t, {least: [50, 80], whole: [50, 80], room: 360, display: 'block'});
    assert.deepStrictEqual([widths, table.is_set], [['', ''], false]);
});

// A table with columns as wide as told, measured in a room: the widths its head's cells were given
//
//     least    each column with its names cut, whole: with none cut
async function measured(t, {least, whole, room, display = 'table'})
{
    const {default: fold_table} = await import(path.join(PUBLIC, 'fold_table.js'));
    const names = new Set(['fold-set']);
    function add(...added) {
        for (const name of added) {
            names.add(name);
        }
    }
    function remove(...removed) {
        for (const name of removed) {
            names.delete(name);
        }
    }
    const cells = least.map((v, i) => ({hidden: false, style: {width: '999px'}, getBoundingClientRect: () => ({width: names.has('fold-whole') ? whole[i] : v})}));
    const table = {
        display,
        offsetWidth: least.reduce((total, v) => total + v, 0),
        classList: {add, remove},
        style: {
            setProperty: function (name, value) {
                table.rest = value;
            },
        },
        querySelector: () => ({children: cells, querySelectorAll: () => []}),
        querySelectorAll: () => [],
    };
    table.parentElement = {parentElement: null, clientWidth: room, querySelector: () => table};
    globalThis.document = {scrollingElement: {scrollTop: 0}};
    globalThis.getComputedStyle = function (element) {
        return {display: element.display, overflowY: 'visible'};
    };
    t.after(function () {
        delete globalThis.document;
        delete globalThis.getComputedStyle;
    });
    const vm = Object.assign(fold_table.data(), {$refs: {room: table.parentElement}, order: []}, fold_table.methods);
    vm.measure();
    return {widths: cells.map(v => v.style.width), table: Object.assign(table, {is_set: names.has('fold-set')})};
}
