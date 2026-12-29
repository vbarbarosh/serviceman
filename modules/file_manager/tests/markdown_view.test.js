const assert = require('assert');
const dom_from_html = require('./dom_from_html');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const FILE = '/home/user/notes/2026/README.md';

test('a Markdown file is drawn as it reads, its header a table over it', async function (t) {
    const html = await html_of(t, ['---', 'Subject: the *guide*', 'From: [the last one](../2025/README.md)', 'Empty:', '---', '', '# Notes', '', 'Some **words** &amp; `a < b`.', '', '- [x] done', '- [ ] open', '', '| a | b |', '|---|--:|', '| 1 | 2 |'].join('\n'));
    assert.match(html, /^<div class="card fm-doc"><table class="fm-doc-header"><tbody><tr><th>Subject<\/th><td>the <em>guide<\/em><\/td><\/tr>/);
    assert.match(html, /<tr><th>Empty<\/th><td><\/td><\/tr><\/tbody><\/table><h1>Notes<\/h1>/);
    assert.match(html, /<p>Some <strong>words<\/strong> &amp; <code>a &lt; b<\/code>\.<\/p>/);
    assert.match(html, /<li><input type="checkbox" disabled checked> done<\/li>/);
    assert.match(html, /<td align="right">2<\/td>/);

    // It begins with a rule, and there is no `name: value` under it
    const plain = await html_of(t, '---\nonly words\n---\n\nand more');
    assert.deepStrictEqual([plain.includes('fm-doc-header'), plain.includes('<hr>'), plain.includes('only words')], [false, true, true]);
});

// Links and pictures are told from the file's own folder, as they are wherever it is read
test('a link leads to a file of the same disk or to another site, and a picture is the disk\'s own', async function (t) {
    const html = await html_of(t, ['[up](../2025/My%20notes.md#top)', '[root](/etc/hosts)', '[site](https://example.com/a)', '[mail](mailto:user@example.com)', '![plan](img/plan.png)', '![far](https://example.com/far.png)', '[![badge](https://example.com/badge.svg)](https://example.com/ci)'].join('\n\n'));
    assert.deepStrictEqual(all(html, /<a [^>]*href="([^"]*)"/g), ['open:/home/user/notes/2025/My notes.md', 'open:/etc/hosts', 'https://example.com/a', 'mailto:user@example.com', 'https://example.com/far.png', 'https://example.com/ci']);
    assert.deepStrictEqual(all(html, /<img [^>]*src="([^"]*)"/g), ['bytes:/home/user/notes/2026/img/plan.png'], 'one of another site is a link to it: fetched, it would say who reads the file');
    assert.match(html, /href="https:\/\/example\.com\/ci"[^>]*>badge<\/a>/);
});

// A file cloned or sent from anywhere is read on a page that may do all its owner can
test('nothing in a file runs, loads or styles the page it is read on', async function (t) {
    for (const [text, drawn] of [
        ['<script>alert(1)</script>', ''],
        ['<style>body {display: none}</style>', ''],
        ['<iframe src="javascript:alert(1)">in it</iframe>', ''],
        ['<svg onload="alert(1)"><a>x</a></svg>', '<p></p>'],
        ['<img src="x.png" onerror="alert(1)" style="position: fixed" class="card" id="app">', '<img src="bytes:/home/user/notes/2026/x.png" alt>'],
        ['<img src="javascript:alert(1)" alt="x">', 'x'],
        ['<div style="position: fixed" class="card" id="app" onclick="alert(1)" align="center">words</div>', '<div align="center">words</div>'],
        ['<a href="javascript:alert(1)" onclick="alert(1)">a link</a>', '<p><span>a link</span></p>'],
        ['[a link](javascript:alert(1))', '<p><span>a link</span></p>'],
        ['[a link](data:text/html,x)', '<p><span>a link</span></p>'],
        ['[a link](vbscript:x)', '<p><span>a link</span></p>'],
        ['<form action="/x"><input name="q"><button>Send</button></form>', '<div>Send</div>'],
        ['<b title="{{ 1 + 1 }}" width="1e9">{{ 1 + 1 }}</b>', '<p><b title="{{ 1 + 1 }}">{{ 1 + 1 }}</b></p>'],
        ['<note>\nsaid aloud\n</note>', '<div>\nsaid aloud\n</div>'],
        ['<parts>\n<part name="a"/>\n</parts>', ''],
    ]) {
        assert.strictEqual((await html_of(t, text)).replace(/^<div class="card fm-doc">|<\/div>$|<!--[^>]*-->/g, '').trim(), drawn, text);
    }
});

// Thrown while the page is drawn it would take the page with it
test('a file the library chokes on is said to be one, and its text is still there to be asked for', async function (t) {
    const html = await html_of(t, `${'>'.repeat(20000)} deep`);
    assert.strictEqual(html, '<div class="card fm-editor-msg bad">It cannot be shown as it reads: Maximum call stack size exceeded</div>');
});

// A plain press on a link stays on this page; with a key held it is the browser's own
test('a press on a link opens the file here, or goes to its heading', async function () {
    const markdown_view = (await import('../ui/markdown_view.js')).default;
    const emitted = [];
    const shown = [];
    const headings = ['Notes', 'What changed?', 'What changed?'].map((v, i) => ({textContent: v, scrollIntoView: () => shown.push(i)}));
    const vm = Object.assign({path: FILE, $el: {querySelectorAll: () => headings}, $emit: (...args) => emitted.push(args)}, markdown_view.methods);
    const event = {button: 0, preventDefault: () => shown.push('stays')};
    vm.click_link(event, {path: '/home/user/notes/2025/README.md', hash: ''});
    assert.deepStrictEqual([emitted, shown], [[['open', '/home/user/notes/2025/README.md']], ['stays']]);
    vm.click_link(Object.assign({}, event, {ctrlKey: true}), {path: '/home/user/x.md', hash: ''});
    vm.click_link(event, {path: FILE, hash: 'what-changed-1'});
    vm.click_link(event, {path: FILE, hash: 'nowhere'});
    assert.deepStrictEqual([emitted.length, shown], [1, ['stays', 'stays', 2, 'stays']]);
});

// The file as the page draws it, with the browser's own reader of HTML stood in for
async function html_of(t, text)
{
    globalThis.DOMParser = function () {
        this.parseFromString = function (html) {
            return {body: dom_from_html(html)};
        };
    };
    t.after(() => delete globalThis.DOMParser);
    const markdown_view = (await import('../ui/markdown_view.js')).default;
    const component = Object.assign({}, markdown_view, {serverPrefetch: markdown_view.created});
    return renderToString(createSSRApp(component, {text, path: FILE, file_url: v => `open:${v}`, picture_url: v => `bytes:${v}`}));
}

function all(text, pattern)
{
    return Array.from(text.matchAll(pattern), v => v[1]);
}
