const assert = require('assert');
const test = require('node:test');

// Every row of chips scrolls on a phone. A chip picked half past its edge comes to the middle, and
// so does the first or the last, as far as the row goes; a press on anything else moves no row.
test('a chip picked comes to the middle of its row', async function (t) {
    const chips_follow = (await import('../src/main/public/chips_follow.js')).default;
    class Element {}
    globalThis.Element = Element;
    t.after(() => delete globalThis.Element);

    // The row stands 14 px from the page's left edge, shows 340 px and is moved by 60
    const moves = [];
    const row = {clientWidth: 340, scrollLeft: 60, scrollTo: v => moves.push(v), getBoundingClientRect: () => ({left: 14})};
    const chip = Object.assign(new Element(), {parentElement: row, offsetWidth: 100, getBoundingClientRect: () => ({left: 304})});
    const heard = [];
    chips_follow({addEventListener: (name, fn) => heard.push([name, fn])});
    assert.deepStrictEqual(heard.map(v => v[0]), ['click']);
    function press(chip_found) {
        const target = Object.assign(new Element(), {closest: v => ((v === '.dt-chips > .chip') ? chip_found : null)});
        heard[0][1]({target});
    }

    // 350 px into the row, 100 wide: 120 px of room on either side of it
    press(chip);
    assert.deepStrictEqual(moves.splice(0), [{left: 230}]);

    press(null);
    heard[0][1]({target: {}});
    assert.deepStrictEqual(moves, []);
});
