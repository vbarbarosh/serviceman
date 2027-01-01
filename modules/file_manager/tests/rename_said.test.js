const assert = require('assert');
const test = require('node:test');

test('names that did not all go are said by count and by the disk\'s own words; one name alone is the disk\'s words alone', async function () {
    const rename_said = (await import('../ui/rename_said.js')).default;
    function taken(name) {
        return `laptop: ${name} is there already`;
    }

    // One name: what the disk said, as it said it
    assert.strictEqual(rename_said('renamed', 1, 0, [taken('report.txt')], ''), 'laptop: report.txt is there already');
    assert.strictEqual(rename_said('moved', 1, 0, [], 'No response from laptop in 15s'), 'No response from laptop in 15s');

    // Several: which went, which stay, and why; the names that are taken are counted, not listed
    assert.strictEqual(rename_said('moved', 3, 2, [taken('b.txt')], ''), '2 of 3 moved, 1 left: laptop: b.txt is there already');
    assert.strictEqual(rename_said('moved', 4, 2, [taken('b.txt'), taken('c.txt')], ''), '2 of 4 moved, 2 left: laptop: b.txt is there already, and 1 more');
    assert.strictEqual(rename_said('moved', 1000000, 1, Array.from({length: 999999}, () => taken('b.txt')), ''), '1 of 1000000 moved, 999999 left: laptop: b.txt is there already, and 999998 more');
    assert.strictEqual(rename_said('moved', 3, 0, [taken('a.txt'), taken('b.txt'), taken('c.txt')], ''), '0 of 3 moved: laptop: a.txt is there already, and 2 more');

    // A refusal that stopped the rest comes last, after what was taken before it
    assert.strictEqual(rename_said('moved', 3, 1, [], 'laptop disconnected'), '1 of 3 moved, 2 left: laptop disconnected');
    assert.strictEqual(rename_said('moved', 5, 1, [taken('b.txt')], 'laptop: EXDEV: cross-device link not permitted'), '1 of 5 moved, 4 left: laptop: b.txt is there already; laptop: EXDEV: cross-device link not permitted');
});
