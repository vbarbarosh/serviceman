const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {parse} = require('@babel/parser');

const ROOT = path.join(__dirname, '..');

// Where a person reads: the pages, what the server and the agent say, the documents and the demos
const PLACES = ['README.md', 'demos', 'docs', 'logline', 'modules', 'src', 'tests/stories', 'tutorials'];

// The word itself, not a part of a name: not machine_card, --machine, remote.machine or machine=
const RE_MACHINE = /(?<![\w$.\-/#@])[Mm]achines?(?![\w$\-/=(]|\.\w)/;

// Alone, or alone in quotes, it is a name too: a field of the API, the key of a column
const RE_KEY = /^machines?$|(["'`])machines?\1/g;

// What is code in a page's template: a mustache, a binding, a directive, the classes
const RE_CODE = /\{\{[\s\S]*?\}\}|\s(?:class|(?:v-|[:@#])[\w:.-]*)="[^"]*"/g;
const RE_STRING = /'[^']*'/g;
const RE_MD_CODE = /```[\s\S]*?```|`[^`]*`/g;

// serviceman has remotes: a machine beside them on a page would be one more thing to learn
test('no page, message or document calls a remote a machine', function () {
    const said = [];
    for (const file of files_of(PLACES)) {
        said.push(...machines_said(file, fs.readFileSync(path.join(ROOT, file), 'utf8')));
    }
    assert.deepStrictEqual(said, []);
});

test('the word is found in a label, a message and a document, and a name that has it is left alone', function () {
    const said = [
        ['page.js', 'const page = {template: `<b title="Machine">{{ name }}</b>`};'],
        ['page.js', 'const page = {template: `<b>{{ (is_one ? "" : \'No machines\') }}</b>`};'],
        ['server.js', 'throw new Error(`No machine named ${name}`);'],
        ['page.md', 'The agent runs on a machine.'],
    ];
    const names = [
        ['page.js', 'const page = {template: `<b class="machine" :key="machine.name" @click="$emit(\'machine\')">{{ machine.name }}</b>`};'],
        ['page.js', 'columns.push({key: \'machine\', label: \'Remote\'});'],
        ['page.md', 'The field `machines`, the flag `--machine`.'],
    ];
    assert.deepStrictEqual(said.map(v => machines_said(...v).length), [1, 1, 1, 1]);
    assert.deepStrictEqual(names.flatMap(v => machines_said(...v)), []);
});

// Where a file's texts have the word, each with what stands around it
function machines_said(file, text)
{
    const out = [];
    for (const part of texts_of(file, text)) {
        const words = part.replace(RE_KEY, '');
        const found = RE_MACHINE.exec(words);
        if (found !== null) {
            out.push(`${file}: ${words.slice(Math.max(0, found.index - 40), found.index + 40).replace(/\s+/g, ' ').trim()}`);
        }
    }
    return out;
}

// The files under these, as people wrote them: no library, and no page made from a document
function files_of(places)
{
    const out = [];
    for (const place of places) {
        if (fs.statSync(path.join(ROOT, place)).isDirectory()) {
            out.push(...files_of(fs.readdirSync(path.join(ROOT, place)).filter(v => ['node_modules', 'vendor', 'data', 'dist'].includes(v) === false).map(v => `${place}/${v}`)));
        }
        else if (/\.(js|mjs|md|svg)$/.test(place) || (place.endsWith('.html') && (place.startsWith('docs/') === false))) {
            out.push(place);
        }
    }
    return out;
}

// The texts of a file that may be read: the strings of a script, the prose of a document
function texts_of(file, text)
{
    if (file.endsWith('.md')) {
        return [text.replace(RE_MD_CODE, '')];
    }
    if (/\.m?js$/.test(file) === false) {
        return [text];
    }
    if (/machine/i.test(text) === false) {
        return [];
    }
    const {tokens} = parse(text, {sourceType: 'unambiguous', allowReturnOutsideFunction: true, tokens: true});
    return tokens.filter(v => ['string', 'template'].includes(v.type.label)).flatMap(v => texts_in(v.value));
}

// A template's own text, and the strings in its code
function texts_in(markup)
{
    return [markup.replace(RE_CODE, ' ')].concat(Array.from(markup.matchAll(RE_CODE), v => v[0].match(RE_STRING) || []).flat());
}
