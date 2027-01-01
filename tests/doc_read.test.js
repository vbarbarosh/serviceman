const assert = require('assert');
const doc_read = require('../src/main/src/helpers/doc_read');
const docs_list = require('../src/main/src/helpers/docs_list');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');
const MODULES = path.join(ROOT, 'modules');
const GITHUB = 'https://github.com/vbarbarosh/serviceman/';

// The book in a section's head leads to its topic, so a section with none is a book that opens
// nothing: a new one gets its `## <name>` in docs/sections.md, in Home's order
test('every section has a topic of its own, with a picture and how it works', async function () {
    const sections = (await categories_of()).filter(v => (v.key !== 'docs'));
    const written = fs.readFileSync(path.join(ROOT, 'docs', 'sections.md'), 'utf8').match(/^## .*$/gm).map(v => v.slice('## '.length));
    assert.deepStrictEqual(written, sections.map(v => v.name), 'docs/sections.md has a topic for each section, in Home\'s order');
    for (const section of sections) {
        const doc = await doc_read(section.key);
        assert.notStrictEqual(doc, null, `${section.key} has its topic`);
        assert.deepStrictEqual([doc.at, doc.name], [section.key, section.name]);
        assert.match(doc.html, /<svg role="img" aria-label="[^"]{10,}" /, `${section.key}: a picture, and its words for who does not see it`);
        assert.strictEqual(doc.parts[0].name, 'How it works', section.key);
        assert.strictEqual(doc.parts.at(-1).name, 'Read more', section.key);
    }
});

// The topic is Machines and its page is at /remotes, as the config calls them; the longer doc of
// that name is at an address of its own
test('Machines opens at /docs/remotes, and the longer doc of them stays where it was', async function () {
    const topic = await doc_read('remotes');
    const longer = await doc_read('reference/remotes');
    assert.deepStrictEqual([topic.name, longer.name], ['Machines', 'Machines']);
    assert.ok(topic.html.includes('href="/docs/reference/remotes"'), 'one leads to the other');
    assert.strictEqual(topic.parts[0].name, 'How it works');
    assert.ok(longer.parts.some(v => (v.name === 'When something is wrong')));
});

// A topic says "press **New token**": a button renamed on the page is renamed in its topic
test('every name a topic has in bold is on a page', async function () {
    const words = page_words();
    const missing = [];
    for (const topic of fs.readFileSync(path.join(ROOT, 'docs', 'sections.md'), 'utf8').split(/^## /m).slice(1)) {
        for (const [, name] of topic.replace(/\s+/g, ' ').matchAll(/\*\*(.+?)\*\*/g)) {
            // `Give it to <name>…` is on a page with the name of what it is pressed on
            if (words.includes(name.replace(/ <name>…$/, ' ')) === false) {
                missing.push(`${topic.split('\n')[0]}: ${name}`);
            }
        }
    }
    assert.deepStrictEqual(missing, []);
});

// Where a link leads is known only once it is drawn: to a doc of the page and a part of it, or
// to a file of the repository on GitHub, in a tab of its own
test('every link of Documentation leads to a part there is, or to a file there is', async function () {
    const docs = new Map();
    for (const at of await addresses_of()) {
        docs.set(at, await doc_read(at));
    }
    const wrong = [];
    let read = 0;
    for (const doc of docs.values()) {
        for (const [tag, href] of doc.html.matchAll(/<a (?:class="anchor" )?href="([^"]+)"[^>]*>/g)) {
            read++;
            if (is_there(href, doc, docs) === false) {
                wrong.push(`${doc.at}: ${href}`);
            }
            if (/^[a-z]+:/.test(href) !== tag.includes(' target="_blank" rel="noopener"')) {
                wrong.push(`${doc.at}: ${tag} opens in the wrong place`);
            }
        }
    }
    // And those a page has of its own: How to open one, on Doors
    for (const [, href] of page_words().matchAll(/ href="(\/docs\/[^"]+)"/g)) {
        read++;
        if (is_there(href, null, docs) === false) {
            wrong.push(`on a page: ${href}`);
        }
    }
    assert.ok(read > 500, `the links were read: ${read}`);
    assert.deepStrictEqual(wrong, []);
});

// An address is looked for among the docs there are, never read as a path
test('an address that is no doc has none, a path least of all', async function () {
    for (const at of ['', 'nothing', 'Tokens', 'docs', 'sections', 'reference', 'reference/sections', 'reference/nothing', 'config.md', 'docs/config.md', '../package.json', 'reference/../../package.json', '/etc/passwd', '__proto__', 'constructor']) {
        assert.strictEqual(await doc_read(at), null, at);
    }
});

// The list says what each doc is in README.md's own words, as a line that stands alone
test('the longer docs are README.md\'s, each with its line', async function () {
    const groups = await docs_list();
    assert.deepStrictEqual(groups.map(v => v.name), ['Reference', 'Tutorials', 'Modules']);
    const docs = groups.flatMap(v => v.docs);
    assert.strictEqual(new Set(docs.map(v => v.at)).size, docs.length, 'no address twice');
    assert.strictEqual(docs.some(v => (v.md === 'docs/sections.md')), false, 'its topics are pages of their own');
    for (const doc of docs) {
        assert.match(doc.at, /^(reference|tutorials|modules)\/[a-z_-]+$/);
        assert.match(doc.says, /^([A-Z]|serviceman|`)/, `${doc.at}: ${doc.says}`);
        assert.strictEqual((await doc_read(doc.at)).name, doc.name);
    }
    // Every doc in docs/ a person reads is on the list; two are notes for who changes the code
    const listed = docs.map(v => v.md).concat('docs/sections.md');
    const written = fs.readdirSync(path.join(ROOT, 'docs')).filter(v => v.endsWith('.md')).map(v => `docs/${v}`);
    assert.deepStrictEqual(written.filter(v => (listed.includes(v) === false)), ['docs/agent-live-upgrade.md', 'docs/orphans.md']);
});

async function categories_of()
{
    return (await import(path.join(PUBLIC, 'categories.js'))).default;
}

// Every address Documentation has: a topic for each section, then the longer docs
async function addresses_of()
{
    const topics = (await categories_of()).filter(v => (v.key !== 'docs')).map(v => v.key);
    return topics.concat((await docs_list()).flatMap(v => v.docs).map(v => v.at));
}

function is_there(href, doc, docs)
{
    if (href.startsWith(GITHUB)) {
        return fs.existsSync(path.join(ROOT, href.slice(GITHUB.length).replace(/^(blob|tree)\/main\//, '').replace(/#.*$/, '')));
    }
    if (/^https?:/.test(href)) {
        return true;
    }
    const [address, hash] = href.split('#');
    if (address === '/docs') {
        return true;
    }
    const target = (address === '') ? doc : docs.get(address.replace(/^\/docs\//, ''));
    return (target !== undefined) && ((hash === undefined) || target.html.includes(` id="${hash}"`));
}

// Everything the page's own files and the modules' say, as one line of words
function page_words()
{
    const dirs = [PUBLIC].concat(fs.readdirSync(MODULES).map(v => path.join(MODULES, v, 'ui')));
    const files = dirs.filter(v => fs.existsSync(v)).flatMap(v => fs.readdirSync(v).filter(vv => /\.(js|html)$/.test(vv)).map(vv => path.join(v, vv)));
    // What Security finds is worded where it is looked for
    files.push(path.join(ROOT, 'src', 'main', 'src', 'helpers', 'security_checks.js'));
    return files.map(v => fs.readFileSync(v, 'utf8')).join('\n').replace(/&times;/g, '×').replace(/\s+/g, ' ');
}
