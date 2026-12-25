const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {nextTick} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Two rows of three cells and one of one, 200x40, 10 px between them
const CELLS = Array.from({length: 7}, (_, i) => ({left: (i % 3)*210, top: Math.floor(i/3)*50, width: 200, height: 40}));

test('a dragged cell goes in at the cell it is over, last under them all', async function () {
    const place_in_cells = await page_file('place_in_cells.js');
    assert.strictEqual(place_in_cells(CELLS, 300, 20), 1, 'over the second');
    assert.strictEqual(place_in_cells(CELLS, 205, 70), 4, 'between two, the one after');
    assert.strictEqual(place_in_cells(CELLS, 100, 45), 0, 'under a row, that row still');
    assert.strictEqual(place_in_cells(CELLS, -30, -10), 0, 'before them all');
    assert.strictEqual(place_in_cells(CELLS, 900, 60), 5, 'after a row, the last of that row');
    assert.strictEqual(place_in_cells(CELLS, 400, 110), 7, 'after the last one');
    assert.strictEqual(place_in_cells(CELLS, 100, 400), 7, 'under them all');
    assert.strictEqual(place_in_cells([], 100, 20), 0, 'none yet');
});

test('a name put at a place takes it, whether it was in the list or not', async function () {
    const names_put = await page_file('names_put.js');
    assert.deepStrictEqual(names_put(['a', 'b', 'c'], 'x', 1), ['a', 'x', 'b', 'c']);
    assert.deepStrictEqual(names_put(['a', 'b', 'c'], 'c', 0), ['c', 'a', 'b']);
    assert.deepStrictEqual(names_put(['a', 'b', 'c'], 'a', 2), ['b', 'c', 'a']);
    assert.deepStrictEqual(names_put(['a', 'b', 'c'], 'a', 3), ['b', 'c', 'a'], 'past the end is the end');
    assert.deepStrictEqual(names_put([], 'x', 0), ['x']);
});

// What is dragged is told where the pointer is, and where its copy stands: held where it was
// pressed, 10 and 5 px into it
test('a press is a drag once it has moved, and is let go where the pointer is', async function () {
    const drag = await drag_of();
    drag.fire('pointermove', {clientX: 113, clientY: 205});
    assert.deepStrictEqual(drag.said, [], 'a hand that shakes');
    drag.fire('pointermove', {clientX: 150, clientY: 225});
    drag.fire('pointermove', {clientX: 0, clientY: 0, pointerId: 2});
    drag.fire('scroll');
    drag.fire('pointerup', {clientX: 160, clientY: 230});
    drag.fire('pointermove', {clientX: 170, clientY: 230});
    assert.deepStrictEqual(drag.said, [
        ['move', {x: 150, y: 225, left: 140, top: 220, width: 200}],
        ['move', {x: 150, y: 225, left: 140, top: 220, width: 200}],
        ['drop', {x: 160, y: 230, left: 150, top: 225, width: 200}],
    ], 'another finger says nothing, what scrolls under it says it again, and after the drop nothing');
    let stopped = 0;
    drag.fire('click', {stopPropagation: () => ++stopped, preventDefault: () => ++stopped});
    assert.strictEqual(stopped, 2, 'the click a browser makes of it is not one');
});

test('a press that never moved is a click, and Escape ends a drag with nothing dropped', async function () {
    const click = await drag_of();
    click.fire('pointerup', {clientX: 111, clientY: 205});
    assert.deepStrictEqual([click.said, click.heard()], [[], []], 'nothing said, nothing listened to any more');
    const drag = await drag_of();
    drag.fire('keydown', {key: 'Escape', stopPropagation: assert.fail});
    drag.fire('pointermove', {clientX: 150, clientY: 225});
    drag.fire('keydown', {key: 'Escape', stopPropagation: () => {}});
    drag.fire('pointerup', {clientX: 150, clientY: 225});
    assert.deepStrictEqual(drag.said.map(v => v[0]), ['move', 'cancel']);
    const other = await drag_of({button: 2});
    assert.deepStrictEqual(other.heard(), [], 'the other buttons drag nothing');
});

test('a click on the left puts one last on the right, once', async function (t) {
    const pick = await pick_of(t, {picked: ['mail']});
    pick.vm.click_put('notes');
    pick.vm.click_put('mail');
    assert.deepStrictEqual(pick.emitted, [['change', ['mail', 'notes']]], 'one that is there stays where it is');
});

test('× takes one off, and the focus goes to the one now in its place', async function () {
    const pick = await pick_drawn(['mail', 'notes', 'shop']);
    await pick.click_off('notes', 1);
    assert.deepStrictEqual([pick.picked, pick.focused], [['mail', 'shop'], ['shop']]);
    await pick.click_off('shop', 1);
    await pick.click_off('mail', 0);
    assert.deepStrictEqual([pick.picked, pick.focused], [[], ['shop', 'mail']], 'after the last there is none');
});

// Three cells in a row here: to the side by one, up and down by a row, no further than the ends
test('an arrow key moves the one whose handle has the focus, and the focus goes with it', async function () {
    const pick = await pick_drawn(['a', 'b', 'c', 'd', 'e']);
    const seen = [];
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'Enter']) {
        const event = {key, currentTarget: {focus: () => pick.focused.push(key)}, preventDefault: () => {}};
        await pick.key_move(event, 'a', pick.picked.indexOf('a'));
        seen.push(`${key} ${pick.picked.join('')}`);
    }
    assert.deepStrictEqual(seen, [
        'ArrowRight bacde',
        'ArrowDown bcdea',
        'ArrowDown bcdea',
        'ArrowUp bacde',
        'ArrowLeft abcde',
        'ArrowLeft abcde',
        'Enter abcde',
    ]);
    assert.deepStrictEqual(pick.focused, ['ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowLeft'], 'once for each that moved it');
});

// What the right column shows while one is dragged is what a drop asks for
test('while one is dragged the right column shows what a drop would leave', async function (t) {
    const pick = await pick_of(t, {picked: ['mail', 'notes', 'shop']});
    pick.vm.held = 'site';
    assert.deepStrictEqual(pick.vm.names_shown, ['mail', 'notes', 'shop'], 'over nothing, what is there');
    pick.vm.place = 1;
    assert.deepStrictEqual(pick.vm.names_shown, ['mail', 'site', 'notes', 'shop']);
    pick.vm.held = 'shop';
    pick.vm.place = 0;
    assert.deepStrictEqual(pick.vm.names_shown, ['shop', 'mail', 'notes'], 'the order is changed the same way');
    pick.vm.place = pick.vm.OFF;
    assert.deepStrictEqual(pick.vm.names_shown, ['mail', 'notes'], 'over the left one it comes off');
    assert.deepStrictEqual(pick.emitted, [], 'and nothing is asked for until it is let go');
});

test('Enter in the find box puts the first that begins with what was typed', async function (t) {
    const pick = await pick_of(t, {picked: ['speed_1']});
    pick.vm.put_first();
    assert.deepStrictEqual(pick.emitted, [], 'nothing typed, nothing put');
    pick.vm.query = 'spe';
    await nextTick();
    assert.deepStrictEqual(pick.vm.items_shown.map(v => v.name), ['inspector', 'speed_1', 'speed_2']);
    pick.vm.put_first();
    pick.vm.query = 'pector';
    pick.vm.put_first();
    pick.vm.query = 'nobody';
    pick.vm.put_first();
    assert.deepStrictEqual(pick.emitted, [['change', ['speed_1', 'speed_2']], ['change', ['speed_1', 'inspector']]]);
});

async function page_file(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}

// A window as far as the page needs it here: what listens to it, fired by hand, a click coming
// before a timer runs out as in a browser. No frame ever comes
function window_make()
{
    const heard = [];
    globalThis.window = {
        innerHeight: 800,
        addEventListener: (name, fn) => heard.push({name, fn}),
        removeEventListener: function (name, fn) {
            const at = heard.findIndex(v => (v.name === name) && (v.fn === fn));
            if (at !== -1) {
                heard.splice(at, 1);
            }
        },
    };
    globalThis.requestAnimationFrame = function () {
        return 1;
    };
    globalThis.cancelAnimationFrame = function () {};
    return {
        heard: () => heard.map(v => v.name),
        fire: function (name, event) {
            for (const {fn} of heard.filter(v => v.name === name)) {
                fn(Object.assign({pointerId: 1}, event));
            }
        },
    };
}

// A press at 110, 205 on a cell at 100, 200, 200 px wide, and what its drag says
async function drag_of(pressed)
{
    const drag_follow = await page_file('drag_follow.js');
    const {fire, heard} = window_make();
    const said = [];
    const currentTarget = {parentElement: null, getBoundingClientRect: () => ({left: 100, top: 200, width: 200})};
    drag_follow(Object.assign({button: 0, clientX: 110, clientY: 205, currentTarget, pointerId: 1}, pressed), {
        move: v => said.push(['move', v]),
        drop: v => said.push(['drop', v]),
        cancel: () => said.push(['cancel']),
    });
    return {fire, heard, said};
}

// The two columns over a handful of apps, `picked` on the right
async function pick_of(t, {picked})
{
    const board_pick = await page_file('board_pick.js');
    window_make();
    const items = ['inspector', 'mail', 'notes', 'shop', 'site', 'speed_1', 'speed_2'].map(v => ({name: v, title: v, hint: '', icon: '', says: '', tone: ''}));
    const pick = component_live(board_pick, {items, picked, words: {all: '', here: '', find: '', none: '', empty: '', put: '', off: ''}});
    t.after(pick.close);
    return pick;
}

// The same with its right column drawn, three cells in a row, a change taken as its parent takes
// it; `focused` is each one whose × was given the focus
async function pick_drawn(picked)
{
    const board_pick = await page_file('board_pick.js');
    const self = Object.assign({}, board_pick.methods, {picked, focused: []});
    self.$emit = function (name, names) {
        self.picked = names;
    };
    self.$nextTick = async function () {};
    self.cells_here = function () {
        return self.picked.map((v, i) => ({offsetTop: Math.floor(i/3)*48, querySelector: () => ({focus: () => self.focused.push(v)})}));
    };
    return self;
}
