const assert = require('assert');
const test = require('node:test');

async function speed_under_of()
{
    return (await import('../ui/speed_under.js')).default;
}

// The sides the label takes for the line's heights one after another, from above the line
function sides_of(speed_under, heights)
{
    let under = false;
    return heights.map(function (y) {
        under = speed_under(under, y);
        return under ? 'under' : 'above';
    });
}

// Above the line, the label stays above while it has room there; at the graph's top it goes under
test('the speed\'s label goes under its line only when there is no room above it', async function () {
    const speed_under = await speed_under_of();
    assert.strictEqual(speed_under(false, 100), false, 'at the bottom');
    assert.strictEqual(speed_under(false, 50), false, 'in the middle');
    assert.strictEqual(speed_under(false, 30), false, 'just room enough');
    assert.strictEqual(speed_under(false, 29), true, 'no room above');
    assert.strictEqual(speed_under(false, 0), true, 'at the top');
});

// Under the line, the label stays under while it has room there; at the graph's bottom it goes
// above
test('the speed\'s label goes above its line only when there is no room under it', async function () {
    const speed_under = await speed_under_of();
    assert.strictEqual(speed_under(true, 0), true, 'at the top');
    assert.strictEqual(speed_under(true, 29), true, 'near the top');
    assert.strictEqual(speed_under(true, 50), true, 'in the middle');
    assert.strictEqual(speed_under(true, 70), true, 'just room enough');
    assert.strictEqual(speed_under(true, 71), false, 'no room under');
    assert.strictEqual(speed_under(true, 100), false, 'at the bottom');
});

// A speed going up and down by a little around where the label once turned (8.0, 5.3, 6.9MB/s
// and back) turns it once, at the first height with no room above, and never back
test('a speed going up and down by a little turns its label once', async function () {
    const speed_under = await speed_under_of();
    assert.deepStrictEqual(sides_of(speed_under, [47, 47, 20, 47, 31, 25, 35, 29, 31, 47, 20, 47]), ['above', 'above', 'under', 'under', 'under', 'under', 'under', 'under', 'under', 'under', 'under', 'under']);
});

// A speed that falls to almost nothing takes the label above, where it stays as the speed comes
// back, until the line is at the top again
test('a speed falling to the bottom and back turns its label at each end only', async function () {
    const speed_under = await speed_under_of();
    assert.deepStrictEqual(sides_of(speed_under, [20, 47, 73, 98, 73, 47, 31, 20, 47]), ['under', 'under', 'above', 'above', 'above', 'above', 'above', 'under', 'under']);
});
