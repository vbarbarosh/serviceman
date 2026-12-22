const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// A table draws a row of the page's own under a row only when there is something in it. A list
// that hands its page's slot on to the table wraps it in a fragment, there even with nothing in
// it: every encrypted volume had an empty row under it
test('a row under a row is drawn only when the page has something for it', async function () {
    const {createCommentVNode, createVNode, Fragment} = await import('vue');
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    const nothing = createCommentVNode('v-if', true);
    const form = createVNode('form');
    const cases = [
        ['no slot at all', undefined, false],
        ['a slot that draws nothing', [nothing], false],
        ['a slot handed on that draws nothing', [createVNode(Fragment, null, [])], false],
        ['fragments with nothing in them', [createVNode(Fragment, null, [nothing, createVNode(Fragment, null, [nothing])]), nothing], false],
        ['a form', [nothing, form], true],
        ['a form handed on', [createVNode(Fragment, null, [nothing, form])], true],
    ];
    for (const [said, nodes, expected] of cases) {
        const slots = (nodes === undefined) ? {} : {below: () => nodes};
        assert.strictEqual(data_table.methods.below_of.call({$slots: slots}, {name: 'notes'}), expected, said);
    }
});
