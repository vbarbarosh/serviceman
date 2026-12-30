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

    // The head of a phone has room for the word alone
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n {4}[^{}]*#head-state \.st-pill-rest,[^{}]*\{\n {8}display: none;\n {4}\}/);
});

// "running · 4m 8s" beside a name: Stop and Restart, right after it, moved at 9s and at 59s, under
// the pointer that was on its way to them
test('how long a thing runs is said in one unit, in a room that holds any of them', async function () {
    const {default: pill_since} = await import(path.join(PUBLIC, 'pill_since.js'));
    const SECOND = 1000;
    const MINUTE = 60*SECOND;
    const DAY = 24*60*MINUTE;
    assert.deepStrictEqual(pill_since('run', 'running', 4*MINUTE + 8*SECOND), {tone: 'run', text: 'running · 4m', title: 'running · 4m 8s'});
    assert.deepStrictEqual([9*SECOND, 59*SECOND, 60*SECOND, 59*MINUTE + 59*SECOND, 60*MINUTE, 41*DAY + 5*MINUTE].map(v => pill_since('run', 'running', v).text), ['running · 9s', 'running · 59s', 'running · 1m', 'running · 59m', 'running · 1h', 'running · 41d']);
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n#head-state \.st-pill-rest \{\n {4}display: inline-block;\n {4}min-width: 4\.8ch;\n {4}font-variant-numeric: tabular-nums;\n/);
});
