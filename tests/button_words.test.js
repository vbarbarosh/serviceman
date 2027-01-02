const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const RE_BUTTON = /<button\b((?:"[^"]*"|[^>"])*)>([\s\S]*?)<\/button>/g;
const RE_WORD = /'([A-Z][^']*)'/g;

// One of these stands where the other did once it is pressed
const TURNS = [['Enable', 'Disable'], ['Start', 'Stop'], ['Run', 'Stop'], ['Pause', 'Resume'], ['Allow', 'Close'], ['Open…', 'Close'], ['Change', 'Reset']];

// A button that says Save and then Saving… would widen under the hand and push what stands beside
// it, were its words not all in data-words, whose longest gives it its width from the start
test('a button whose word changes has room for the longest of them', function () {
    const narrow = [];
    for (const file of pages_of()) {
        const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
        for (const [, attributes, inner] of text.matchAll(RE_BUTTON)) {
            const missing = words_of(inner).filter(v => words_held(attributes + inner).includes(v) === false);
            if (missing.length > 0) {
                narrow.push(`${file}: ${missing.join(', ')}`);
            }
        }
    }
    assert.deepStrictEqual(narrow, []);
});

// Disable pressed, a wider Enable came in its place and pushed the state beside it
test('a button and the one that takes its place are as wide as each other', function () {
    const narrow = [];
    let count = 0;
    for (const file of pages_of()) {
        const buttons = Array.from(fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(RE_BUTTON))
            .filter(v => / v-(?:if|else)/.test(v[1]))
            .map(v => ({word: v[2].replace(/<[^>]*>/g, '').trim(), held: words_held(v[1] + v[2])}));
        for (const {word, held} of buttons) {
            const turns = TURNS.filter(v => v.includes(word) && v.every(vv => buttons.some(vvv => vvv.word === vv)));
            count += turns.length;
            if ((turns.length > 0) && turns.every(v => v.every(vv => held.includes(vv)) === false)) {
                narrow.push(`${file}: ${word}`);
            }
        }
    }
    assert.deepStrictEqual(narrow, []);
    assert.strictEqual(count, 26, 'of them found');
});

// In a row that lets a long value break anywhere, the room of the unseen words was that of a letter,
// and Enable pushed Manual aside as it became Enabling…
test('the words that give a button its width do not break, whatever the row around them does', function () {
    const css = fs.readFileSync(path.join(ROOT, 'src/main/public/serviceman.css'), 'utf8');
    const rules = Array.from(css.matchAll(/^\[data-words\]::before \{([^}]*)\}/gm), v => v[1]);
    assert.strictEqual(rules.length, 1);
    assert.match(rules[0], /width: min-content;[^]*white-space: normal;\s*overflow-wrap: normal;/);
});

// The page's own files and the modules', the ones with components in them
function pages_of()
{
    const folders = ['src/main/public'].concat(fs.readdirSync(path.join(ROOT, 'modules')).map(v => `modules/${v}/ui`));
    return folders.flatMap(v => fs.readdirSync(path.join(ROOT, v)).filter(vv => vv.endsWith('.js')).map(vv => `${v}/${vv}`));
}

// The words one expression of a button picks from, when there is more than one
function words_of(inner)
{
    return Array.from(inner.matchAll(/\{\{(.*?)\}\}/g), v => Array.from(v[1].matchAll(RE_WORD), vv => vv[1])).filter(v => v.length > 1).flat();
}

// The words data-words has, a space between two, a no-break space inside one
function words_held(markup)
{
    return Array.from(markup.matchAll(/ data-words="([^"]*)"/g), v => v[1].split(' ').map(vv => vv.replaceAll('&nbsp;', ' '))).flat();
}
