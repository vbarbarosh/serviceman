const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Rows 40 px tall from the top of the rows, the rows 100 px down the table's room, 600 px wide
const ROW_H = 40;
const BODY_TOP = 100;

// A drag over the rows of a table with boxes draws a rectangle from where it was pressed to the
// pointer, kept inside the rows, and ticks every row it crosses: the ticks before it kept with
// Ctrl, Shift or Cmd, never a row that cannot be ticked; Esc puts back the ticks it began with.
// It begins only once the pointer has moved 4 px, and only on a row's empty part, the left button
test('a drag over the rows ticks the rows its rectangle crosses', async function (t) {
    const window_said = [];
    globalThis.window = {
        addEventListener: function (name) {
            window_said.push(`+${name}`);
        },
        removeEventListener: function (name) {
            window_said.push(`-${name}`);
        },
        getSelection: function () {
            return {removeAllRanges: () => window_said.push('selection cleared')};
        },
    };
    globalThis.requestAnimationFrame = function () {
        return 7;
    };
    globalThis.cancelAnimationFrame = function () {};
    t.after(function () {
        delete globalThis.window;
        delete globalThis.requestAnimationFrame;
        delete globalThis.cancelAnimationFrame;
    });
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    const rows = ['apps', 'backups', 'bin', 'llm', 'logs', 'snap'].map(v => ({name: v, able: (v !== 'llm')}));

    const table = table_of(data_table, rows, ['snap']);
    table.band_down(press(300, 10 + BODY_TOP + ROW_H));
    assert.deepStrictEqual(window_said, ['+mousemove', '+mouseup', '+keydown', '+scroll'], 'it follows the pointer');
    table.band_move(moved(302, 12 + BODY_TOP + ROW_H));
    assert.strictEqual(table.band, null, 'under 4 px it is still a click');
    table.band_move(moved(320, 30 + BODY_TOP + 3*ROW_H));
    assert.ok(window_said.includes('selection cleared'));
    assert.deepStrictEqual(table.band, {left: 300, top: BODY_TOP + 50, width: 20, height: 100});
    assert.deepStrictEqual(table.said.at(-1), ['backups', 'bin'], 'the rows it crosses but llm, which cannot be ticked; snap, ticked before, is let go');

    // Past the rows' end it stops at their last row
    table.band_move(moved(320, BODY_TOP + 900));
    assert.deepStrictEqual(table.band, {left: 300, top: BODY_TOP + 50, width: 20, height: 6*ROW_H - 50});
    assert.deepStrictEqual(table.said.at(-1), ['backups', 'bin', 'logs', 'snap']);

    // Esc: the ticks it began with
    table.band_key({key: 'Escape', stopPropagation: function () {}});
    assert.deepStrictEqual(table.said.at(-1), ['snap']);
    assert.strictEqual(table.band, null);
    assert.deepStrictEqual(window_said.slice(-4), ['-mousemove', '-mouseup', '-keydown', '-scroll']);

    // Ctrl keeps what was ticked, and adds the rows crossed
    const adding = table_of(data_table, rows, ['apps']);
    adding.band_down(Object.assign(press(300, 5 + BODY_TOP + 4*ROW_H), {ctrlKey: true}));
    adding.band_move(moved(300, 5 + BODY_TOP + 5*ROW_H));
    assert.deepStrictEqual(adding.said.at(-1), ['apps', 'logs', 'snap']);
    adding.band_up();
    assert.strictEqual(adding.band, null, 'let go: the rectangle goes, the ticks stay');
    assert.ok(window_said.includes('+click'), 'the click it ends in is eaten');
    await new Promise(v => setTimeout(v, 5));
    assert.strictEqual(window_said.at(-1), '-click', 'and only that one');

    // A link, a button, a box, or the right button: no rectangle
    for (const event of [press(300, BODY_TOP + 5, 'a'), press(300, BODY_TOP + 5, 'input'), Object.assign(press(300, BODY_TOP + 5), {button: 2})]) {
        const other = table_of(data_table, rows, []);
        other.band_down(event);
        assert.strictEqual(other.banding, null);
        assert.strictEqual(event.prevented, false);
    }
    // A table with no boxes draws none
    const plain = table_of(data_table, rows, undefined);
    plain.band_down(press(300, BODY_TOP + 5));
    assert.strictEqual(plain.banding, null);
});

// The table as the page reads it, its rows laid out ROW_H apart under the room's top, and what it
// emits kept in said
function table_of(component, rows, selected)
{
    const vm = Object.assign(component.data(), {columns: [{key: 'name'}], rows, row_key: 'name', selected, tickable: (v => v.able), framed: false, limit: null, banding: null, said: []});
    for (const [key, method] of Object.entries(component.methods)) {
        vm[key] = method.bind(vm);
    }
    for (const [key, computed] of Object.entries(component.computed)) {
        Object.defineProperty(vm, key, {get: () => computed.call(vm)});
    }
    vm.$emit = function (name, keys) {
        assert.strictEqual(name, 'selected');
        vm.said.push(keys);
        vm.selected = keys;
    };
    const trs = rows.map(function (row, i) {
        return {dataset: {row: String(i)}, getBoundingClientRect: () => ({top: BODY_TOP + i*ROW_H, bottom: BODY_TOP + (i + 1)*ROW_H})};
    });
    vm.$refs = {body: {getBoundingClientRect: () => ({left: 0, top: BODY_TOP, width: 600, height: rows.length*ROW_H}), querySelectorAll: () => trs}};
    vm.$el = {parentElement: null, getBoundingClientRect: () => ({left: 0, top: 0})};
    return vm;
}

// A press of the left button at x, y on a cell, or on an element of the kind named
function press(x, y, kind)
{
    const out = {button: 0, clientX: x, clientY: y, ctrlKey: false, shiftKey: false, metaKey: false, prevented: false};
    out.target = {closest: v => (((kind !== undefined) && v.split(', ').includes(kind)) ? {} : null)};
    out.preventDefault = function () {
        out.prevented = true;
    };
    return out;
}

function moved(x, y)
{
    return {clientX: x, clientY: y};
}
