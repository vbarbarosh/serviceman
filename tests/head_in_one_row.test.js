const assert = require('assert');
const component_drive = require('./component_drive.js');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The rules a phone and a short window have for a head in one row, and the page's own text
const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
const page = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');

function brief_rules()
{
    const found = /\n@media \(max-width: 600px\), \(max-height: 500px\) \{\n([\s\S]*?)\n\}\n/.exec(css);
    assert.notStrictEqual(found, null, 'a phone and a short window have rules of their own');
    return found[1];
}

// A remote's head is 505 px tall on a phone, its buttons, its charts and a month of dots, and it
// stood over every tab: who pressed Files saw no file
test('a phone has the whole head on the tab a page opens on, and one row of it on the others', function () {
    assert.deepStrictEqual(page.match(/<div [^>]*class="item-card"[^>]*>/g), [
        '<div ref="head" class="item-card" :class="{\'item-brief\': (tab_now !== tabs_shown[0].key)}">',
        '<div ref="head" class="item-card" :class="{\'item-brief\': (tab_now !== tab_first)}">',
    ], 'a remote\'s and a service\'s');
    const rules = brief_rules();
    const hidden = /((?: {4}\.item-brief [^\n]+,\n)+ {4}[^\n]+) \{\n {8}display: none;\n {4}\}/.exec(rules);
    assert.notStrictEqual(hidden, null, 'what the row leaves out');
    assert.deepStrictEqual(hidden[1].split(',\n').map(v => v.trim().replace(/^\.item-brief /, '')), [
        '.item-tile',
        '.item-line',
        '.item-facts',
        '.item-uptime',
        '.charts-switch',
        '.item-side button:has(+ .item-menu-wrap)',
        '.item-name > .st-pill + .st-pill',
        '.item-why',
        '.st-pill-rest',
    ]);
    assert.match(rules, /\n {4}\.item-brief \.item-name h1 \{\n(?: {8}[^\n]+\n)* {8}text-overflow: ellipsis;\n {8}white-space: nowrap;\n {4}\}/, 'a long name is cut, the row stays one');
});

// What stops, starts and restarts a service is on every tab, its icon alone: its words are what a
// reader of the page is told. Beside ⋯ a remote has Service, only a plus for an icon, which
// over a list of files says another thing: it is in the menu, in words. While the remote is away
// both stay where they are, and Shell waits; one only named so far has Install in their place
test('the head in one row keeps its buttons, or has them in its menu', function () {
    const rules = brief_rules();
    assert.match(rules, /\n {4}\.item-brief \.item-acts > button \{\n(?: {8}[^\n]+\n)* {8}width: 36px;\n(?: {8}[^\n]+\n)* {8}font-size: 0;\n {4}\}/);
    assert.match(page, /<button type="button" role="menuitem" :class="\{'item-brief-row': \(is_new === false\)\}" @click="menu_pick\(\(\) => \$emit\('create', view\.name\)\)">New service<\/button>/);
    assert.match(css, /\n\.item-menu > \.item-brief-row \{\n {4}display: none;\n\}\n/, 'the whole head has a button for it');
    assert.match(rules, /\n {4}\.item-brief \.item-menu > \.item-brief-row \{\n {8}display: flex;\n {4}\}/);
    const acts = /<div class="item-side">[\s\S]*?<span class="item-menu-wrap">/.exec(page)[0].split('\n').filter(v => /^ *<button /.test(v));
    assert.deepStrictEqual(acts.map(v => [/v-(?:if|else)[^>]*? type/.exec(v)[0], />([^<>]+)<\/button>$/.exec(v)[1]]), [
        ['v-if="(is_new === false)" type', 'Shell'],
        ['v-if="(is_new === false)" type', 'Service'],
        ['v-else type', 'Install agent'],
    ], 'the one beside the menu, linked or away');
    assert.match(acts[0], / :disabled="\(view\.phase !== 'online'\)"/);
    assert.match(page, /\{key: 'install', label: 'Install', main: false, online: false, /);
});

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
});

// Left scrolled as it was, a page whose head went from 505 px to one row showed the new tab from
// its middle; a head as tall as before leaves the tabs' row under the finger that pressed it
test('a tab under a head of another height opens at the page\'s top', async function (t) {
    const {default: page_at_top} = await import(path.join(PUBLIC, 'page_at_top.js'));
    const was = {getComputedStyle: globalThis.getComputedStyle, document: globalThis.document};
    t.after(() => Object.assign(globalThis, was));
    globalThis.getComputedStyle = function (element) {
        return {overflowY: element.overflow};
    };
    globalThis.document = {scrollingElement: {scrollTop: 40}};

    const section = {overflow: 'auto', parentElement: null, scrollTop: 300};
    const card = {offsetHeight: 505, parentElement: {overflow: 'visible', parentElement: section}};
    const same = page_at_top(card, Promise.resolve());
    await same;
    assert.strictEqual(section.scrollTop, 300, 'the head as tall as before');

    const other = page_at_top(card, Promise.resolve());
    card.offsetHeight = 106;
    await other;
    assert.strictEqual(section.scrollTop, 0, 'the head in one row now');
    assert.strictEqual(globalThis.document.scrollingElement.scrollTop, 40, 'only what scrolls it is moved');

    // Where nothing around the head scrolls, the window does
    section.overflow = 'visible';
    const window_moved = page_at_top(card, Promise.resolve());
    card.offsetHeight = 505;
    await window_moved;
    assert.strictEqual(globalThis.document.scrollingElement.scrollTop, 0);

    const calls = page.match(/\n {8}tab_now: function \(\) \{\n {12}page_at_top\(this\.\$refs\.head, this\.\$nextTick\(\)\);\n {8}\},\n/g);
    assert.strictEqual((calls || []).length, 2, 'a remote\'s page and a service\'s');
});
