const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const RE_BUTTON = /<button\b((?:"[^"]*"|[^>"])*)>([\s\S]*?)<\/button>/g;
const RE_WORD = /'([A-Z][^']*)'/g;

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
