const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Four boxes of When it runs stood empty, and five of Copies: how long a start or a stop may take
// was nowhere to be read
test('an empty box of a time shows, in grey, the default it stands in for, in the default\'s unit', async function () {
    assert.deepStrictEqual(await box_read('', '10m'), {typed: '', grey: '10', unit: 'm'});
    assert.deepStrictEqual(await box_read('', '120s'), {typed: '', grey: '120', unit: 's'});
    assert.deepStrictEqual(await box_read(undefined, '1.5h'), {typed: '', grey: '1.5', unit: 'h'}, 'a field the config does not have');
});

test('a time of its own stands in the box, and one the box cannot read is typed as it is', async function () {
    assert.deepStrictEqual(await box_read('90s', '10m'), {typed: '90', grey: '10', unit: 's'});
    assert.deepStrictEqual(await box_read('45', '10m'), {typed: '45', grey: '10', unit: 's'}, 'a bare number is seconds, as the config reads it');
    assert.deepStrictEqual(await box_read('soon', '10m'), {typed: 'soon', grey: '10m', unit: null});
});

test('every box of a time in the form has a default to show', function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'service_form.js'), 'utf8');
    const boxes = Array.from(text.matchAll(/<duration\b[^>]*\/>/g)).map(v => v[0]);
    assert.strictEqual(boxes.length, 18, 'nine of a new service, and the same nine in its Settings');
    assert.deepStrictEqual(boxes.filter(v => (v.includes('placeholder="') === false)), []);
});

// The box as it is drawn: {typed, grey, unit}, unit null for a box that takes any words
async function box_read(value, fallback)
{
    const text = fs.readFileSync(path.join(PUBLIC, 'service_form.js'), 'utf8');
    const names = Array.from(text.matchAll(/^import (\w+) from /gm)).map(v => v[1]);
    const form = new Function(...names, `'use strict';\n${text.replace(/^import .*$/gm, '').replace(/^export default (\w+);$/m, 'return $1;')}`)();
    const html = await renderToString(createSSRApp(form.components.duration, {modelValue: value, placeholder: fallback}));
    const unit = /<option value="(\w+)" selected/.exec(html);
    return {
        typed: attribute_read(html, 'value'),
        grey: attribute_read(html, 'placeholder'),
        unit: (unit === null) ? null : unit[1],
    };
}

function attribute_read(html, name)
{
    const found = new RegExp(`<input[^>]*? ${name}="([^"]*)"`).exec(html);
    return (found === null) ? '' : found[1];
}
