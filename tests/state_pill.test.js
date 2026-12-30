const assert = require('assert');
const component_drive = require('./component_drive.js');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

test('a pill says its state\'s word and what follows it apart, together the text it was given', async function () {
    const {default: state_pill} = await import(path.join(PUBLIC, 'state_pill.js'));
    const cases = [
        ['online · up 12d 8h 37m', 'online', ' · up 12d 8h 37m'],
        ['failed', 'failed', ''],
        ['pulling · 40% · 2m left', 'pulling', ' · 40% · 2m left'],
        ['', '', ''],
    ];
    for (const [text, word, rest] of cases) {
        const pill = component_drive(state_pill, {tone: 'run', text});
        assert.deepStrictEqual([pill.word, pill.rest], [word, rest]);
    }
    assert.ok(state_pill.template.includes('<span>{{ word }}<span v-if="(rest !== \'\')" class="st-pill-rest">{{ rest }}</span></span>'), state_pill.template);

    // The bar of a phone has room for the word alone
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n {4}[^{}]*#bar-item \.st-pill-rest,[^{}]*\{\n {8}display: none;\n {4}\}/);
});
