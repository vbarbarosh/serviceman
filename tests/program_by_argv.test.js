const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// A program and its arguments with no shell between (docs/config.md), and one given as a line
const BY_ARGV = {name: 'notes', type: 'shell', remote: 'laptop', publish: {host: 'notes.localhost', port: 8081}, argv: ['node', 'src/http.js']};
const BY_LINE = {name: 'shop', type: 'shell', remote: 'laptop', publish: {host: 'shop.localhost', port: 8082}, command: 'npm start'};

// Its page said "no command yet", and Save of any card opened What runs in its place: a line had
// to be written there, over an argv that ran well, before its name or its hours could change
test('a program the config gives as argv is changed on its page, and its argv stays', async function (t) {
    const form = await form_of(BY_ARGV);
    assert.strictEqual(form.summary_of('runs', form.model).lines[0], 'node src/http.js');

    const sent = answers(t);
    form.section_open('name');
    form.draft.title = 'My notes';
    assert.strictEqual(await form.section_save(), true);
    assert.deepStrictEqual(sent, [Object.assign({}, BY_ARGV, {title: 'My notes'})]);
    assert.strictEqual(form.editing, '');

    // A line typed into the card takes its place, as before
    form.section_open('runs');
    form.draft.command = 'npm start';
    assert.strictEqual(await form.section_save(), true);
    assert.strictEqual(sent[1].command, 'npm start');
    assert.strictEqual(sent[1].argv, undefined);
});

// Save opened the form with something wrong and said nothing there: the press looked lost
test('a save that opens another card says there what is to be put right', async function (t) {
    const form = await form_of(BY_LINE);
    const sent = answers(t);
    form.section_open('runs');
    form.draft.command = '';
    form.section_open('name');
    form.draft.title = 'Shop';
    assert.strictEqual(await form.section_save(), false);
    assert.strictEqual(form.editing, 'runs');
    assert.strictEqual(form.problems.command, 'A program needs the line that runs it.');
    assert.deepStrictEqual(sent, []);
});

// What the form sends, each answered as saved
function answers(t)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        out.push(JSON.parse(options.body).service);
        return new Response('{"ok": true}');
    });
    return out;
}

// The form of a service as its page opens it, by the page's own code
async function form_of(entry)
{
    const kept = ['./brought_from_forwards.js', './brought_said.js', './plural.js', './secret_name_said.js', './secret_rows_write.js', './service_command_join.js', './service_command_lines.js', './service_command_parts.js', './service_from_form.js', './service_keeps_said.js', './service_kind.js', './service_row_said.js'];
    const text = fs.readFileSync(path.join(PUBLIC, 'service_form.js'), 'utf8');
    const names = [];
    const values = [];
    for (const [, name, from] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(name);
        values.push(kept.includes(from) ? (await import(path.join(PUBLIC, from))).default : undefined);
    }
    const form = new Function(...names, `'use strict';\n${text.replace(/^import .*$/gm, '').replace(/^export default (\w+);$/m, 'return $1;')}`)(...values);
    return component_drive(form, {original: entry, names: [], remotes: [{name: 'laptop', title: 'Laptop', phase: 'online'}], tied: []});
}
