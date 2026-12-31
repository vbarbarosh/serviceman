const assert = require('assert');
const component_from_file = require('./component_from_file');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const CSS = path.join(__dirname, '../src/main/public/serviceman.css');

// An open card is the first one, and the page stayed where it was: on a phone, Edit pressed on one
// of the lower cards opened it above the window, with nothing to see but the others, greyed
test('a card of Settings opens in sight, however far down its Edit is', async function () {
    const {watch} = await component_from_file('service_form.js', 'service_form');
    const shown = [];
    const form = {
        $el: {
            querySelector: function (selector) {
                return selector.includes('#svc-gone') ? null : {scrollIntoView: v => shown.push([selector, v])};
            },
        },
    };
    for (const id of ['keep', '', 'gone']) {
        watch.editing.handler.call(form, id);
    }
    assert.deepStrictEqual(shown, [['#svc-keep .svc-head', {block: 'nearest'}]], 'one in sight stays where it is');
    assert.strictEqual(watch.editing.flush, 'post', 'once it stands where it opens');
    assert.match(fs.readFileSync(CSS, 'utf8'), /\.svc-sec\.open \.svc-head \{\s+scroll-margin-top: calc\(var\(--slim-h, 0px\) \+ 18px\);/, 'clear of the row that stays at the top');
});
