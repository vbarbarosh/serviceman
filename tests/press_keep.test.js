const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The page as the browser lays it out, as far as a press needs it: a box that scrolls, stopping
// at either end, its padding under the last line counted in; a control at `offset` px in it, or,
// with cursor_field, the field a terminal keeps at its cursor; frames run when asked
function page_of(t, {content, height, offset, top, in_place, cursor_field})
{
    class Element {}
    const listeners = {};
    const scrolls = [];
    const box = Object.assign(new Element(), {
        overflow_y: 'auto',
        parentElement: null,
        content,
        clientHeight: height,
        padding: 48,
        style: {paddingBottom: ''},
        at: 0,
        addEventListener: (name, fn) => scrolls.push(fn),
    });
    Object.defineProperty(box, 'scrollHeight', {get: () => box.content + ((box.style.paddingBottom === '') ? box.padding : parseFloat(box.style.paddingBottom))});
    Object.defineProperty(box, 'scrollTop', {
        get: () => box.at,
        set: function (value) {
            box.at = Math.max(0, Math.min(value, box.scrollHeight - box.clientHeight));
            for (const scrolled of scrolls) {
                scrolled();
            }
        },
    });
    const control = Object.assign(new Element(), {parentElement: box, isConnected: true, offset});
    control.closest = function (selector) {
        return (selector.includes('.xterm') ? (cursor_field === true) : in_place) ? control : null;
    };
    control.getBoundingClientRect = function () {
        return {top: control.offset - box.scrollTop};
    };
    const frames = [];
    const root = {
        contains: () => true,
        addEventListener: (name, fn) => (listeners[name] = fn),
    };
    globalThis.Element = Element;
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow_y, paddingBottom: `${element.padding}px`};
    };
    globalThis.requestAnimationFrame = function (callback) {
        frames.push(callback);
    };
    t.after(function () {
        delete globalThis.Element;
        delete globalThis.getComputedStyle;
        delete globalThis.requestAnimationFrame;
    });
    box.scrollTop = top;
    return {
        box,
        control,
        root,
        // An event of the reader's, as the page hears it before the control's own handlers
        fire: (name, target) => listeners[name]({target: (target === undefined) ? control : target, key: ''}),
        // The browser's layout after a change: the scroll stopped at the end that came nearer
        layout: () => (box.scrollTop = box.scrollTop),
        // A few frames, as many as the press's changes take to land
        run: function () {
            for (let i = 0; i < 5; ++i) {
                for (const callback of frames.splice(0)) {
                    callback();
                }
            }
        },
        seen: () => control.getBoundingClientRect().top,
    };
}

async function press_keep_of()
{
    return (await import(path.join(PUBLIC, 'press_keep.js'))).default;
}

// A row taken away above the pressed chip: the box scrolls up with it, the chip stays
test('a press that takes a row away above its control leaves the control where it was', async function (t) {
    const press_keep = await press_keep_of();
    const page = page_of(t, {content: 1000, height: 500, offset: 400, top: 200, in_place: true});
    press_keep(page.root);
    page.fire('click');
    page.box.content -= 44;
    page.control.offset -= 44;
    page.layout();
    assert.strictEqual(page.seen(), 156, 'without the keeping, the chip moved up a row');
    page.run();
    assert.deepStrictEqual([page.seen(), page.box.scrollTop], [200, 156]);
});

// The browser keeping a row under the chip in place as rows come above that row: the page
// scrolls down a row, and the chip went up with it
test('the browser keeping a row under the pressed control moves the control no more', async function (t) {
    const press_keep = await press_keep_of();
    const page = page_of(t, {content: 1000, height: 500, offset: 400, top: 200, in_place: true});
    press_keep(page.root);
    page.fire('click');
    page.box.content += 44;
    page.box.scrollTop += 44;
    assert.strictEqual(page.seen(), 156, 'without the keeping, the chip moved up a row');
    page.run();
    assert.deepStrictEqual([page.seen(), page.box.scrollTop], [200, 200]);
});

// At the page's end, a row taken away under the chip: the browser stops the scroll at the end
// that came nearer, and the chip went down; the end gets room for it instead, and the room goes
// as the reader scrolls back up, the place they look at not moving
test('at the page\'s end, the room the pressed control needs is given, and taken back as the reader scrolls up', async function (t) {
    const press_keep = await press_keep_of();
    const page = page_of(t, {content: 1000, height: 500, offset: 700, top: 548, in_place: true});
    press_keep(page.root);
    page.fire('click');
    page.box.content -= 44;
    page.layout();
    assert.strictEqual(page.seen(), 196, 'without the keeping, the chip moved down a row');
    page.run();
    assert.deepStrictEqual([page.seen(), page.box.scrollTop, page.box.style.paddingBottom], [152, 548, '92px']);

    page.fire('wheel');
    page.box.scrollTop = 448;
    assert.deepStrictEqual([page.seen(), page.box.scrollTop, page.box.style.paddingBottom], [252, 448, '']);
});

// A tab, a link or a button that opens another place: its page moves on purpose
test('a press that takes the reader elsewhere is let be', async function (t) {
    const press_keep = await press_keep_of();
    const page = page_of(t, {content: 1000, height: 500, offset: 400, top: 200, in_place: false});
    press_keep(page.root);
    page.fire('click');
    page.box.scrollTop = 0;
    page.run();
    assert.deepStrictEqual([page.seen(), page.box.scrollTop], [400, 0]);
});

// Enter in a terminal takes its cursor a line down, and the field at the cursor with it. Held
// where it was, that field had the terminal's box scrolled and given room, and the room folded
// the terminal to nothing
test('what is typed in a terminal scrolls nothing and is given no room', async function (t) {
    const press_keep = await press_keep_of();
    const page = page_of(t, {content: 452, height: 500, offset: 60, top: 0, in_place: true, cursor_field: true});
    press_keep(page.root);
    page.fire('input');
    page.control.offset += 15;
    page.run();
    assert.deepStrictEqual([page.seen(), page.box.scrollTop, page.box.style.paddingBottom], [75, 0, '']);
});

// The reader scrolls, or presses something else, before the change lands: the change moves
// the page as it will
test('the reader\'s own scroll or press ends the keeping', async function (t) {
    const press_keep = await press_keep_of();
    for (const [name, target] of [['wheel', undefined], ['pointerdown', undefined], ['click', {closest: () => null}]]) {
        const page = page_of(t, {content: 1000, height: 500, offset: 400, top: 200, in_place: true});
        press_keep(page.root);
        page.fire('click');
        page.fire(name, (target === undefined) ? undefined : Object.assign(new globalThis.Element(), target));
        page.box.content -= 44;
        page.control.offset -= 44;
        page.layout();
        page.run();
        assert.deepStrictEqual([name, page.seen()], [name, 156]);
    }
});

// A letter typed brings the bar of Save over its field, and the page scrolls the field out from under it
test('a control its page moves on purpose stays where the page put it, once the page says so', async function (t) {
    const press_keep = await press_keep_of();
    const seen = [true, false].map(function (is_said) {
        const page = page_of(t, {content: 1000, height: 500, offset: 400, top: 200, in_place: true});
        press_keep(page.root);
        page.fire('input');
        if (is_said) {
            page.fire('place_moved');
        }
        page.box.scrollTop += 31;
        page.run();
        return page.seen();
    });
    assert.deepStrictEqual(seen, [169, 200]);
});
