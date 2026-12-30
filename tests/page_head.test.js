const assert = require('assert');
const component_drive = require('./component_drive.js');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

async function categories_of()
{
    return (await import(path.join(PUBLIC, 'categories.js')));
}

// Every page of the page's own, as one text: where each category's head is drawn
function page_text()
{
    return fs.readdirSync(PUBLIC).filter(v => v.endsWith('.js')).map(v => fs.readFileSync(path.join(PUBLIC, v), 'utf8')).join('\n');
}

// The page's own and its modules': everywhere a list is drawn
function list_text()
{
    const modules = path.join(PUBLIC, '..', '..', '..', 'modules');
    const folders = fs.readdirSync(modules).map(v => path.join(modules, v, 'ui')).filter(v => fs.existsSync(v));
    const files = folders.flatMap(v => fs.readdirSync(v).map(vv => path.join(v, vv))).filter(v => v.endsWith('.js'));
    return [page_text(), ...files.map(v => fs.readFileSync(v, 'utf8'))].join('\n');
}

// In a window 800 px wide the words on how the fleet stands wrapped into seven lines, and the bar
// grew from 53 px to 167 over every page
test('serviceman\'s bar is a row tall at any width, its words whole in their tooltip', function () {
    assert.match(page_text(), /<span class="muted" id="summary" :title="summary">\{\{ summary \}\}<\/span>/);
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\nheader \.muted \{\n    flex: 1 1 10rem;\n    min-width: 0;\n    overflow: hidden;\n    white-space: nowrap;\n    text-overflow: ellipsis;\n\}/);
});

// The browser draws the arrow of a list to pick from against its edge, whatever room the list keeps:
// every list has the page's own, and what a place says of its lists comes before it, so that a
// padding or a background there leaves the arrow its room. A button that opens a list has the same
test('every list to pick from has one arrow, with room beside it', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const rule = 'select:not([multiple]):not([size]) {\n    padding-right: 34px;\n    background-image: var(--list-arrow);\n';
    assert.ok(css.includes(rule), 'the list\'s own arrow');
    assert.strictEqual(css.match(/\n {4}--list-arrow: url\("data:image\/svg\+xml,/g).length, 2, 'in each theme');
    assert.match(css.slice(css.indexOf(rule)), /^[^}]*\n {4}background-position: right 10px center;\n[^}]*\n {4}appearance: none;\n\}/);
    assert.doesNotMatch(css.slice(css.indexOf(rule) + 1), /\bselect\b[^{}]*\{/, 'no place\'s rule after it');
    assert.doesNotMatch(page_text(), / ▾</, 'no arrow written as a letter');
});

// A folder with no files said so against its card's edge, 0 px from it: the room was given to the
// words of one kind of card and the folder's list is in the other. A list shown only while it has
// rows needs neither
test('a list with nothing in it has a row\'s room round its words, whatever card it is in', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const room = css.match(/\n((?:[^\n{}]+,\n)*[^\n{}]+) \{\n {4}padding: 18px 14px;\n\}/g).join('\n');
    assert.match(room, /\.dt-card > \.data-table-empty/, 'a framed table\'s card');
    assert.match(room, /\.dt-banded > \.data-table-empty/, 'a card that holds a table under tools of its own');
    const tables = list_text().match(/<data-table(?:\s+[^\s=>"]+(?:="[^"]*")?)*\s*\/?>/g);
    assert.ok(tables.length > 25, `${tables.length} tables`);
    for (const table of tables.filter(v => /\sv-if="[^"]*\.length > 0/.test(v) === false)) {
        assert.match(table, /\sframed[\s/>]|class="[^"]*\bdt-banded\b/, `one of the two cards: ${table.slice(0, 120)}`);
    }
});

// The kit draws every category's page with one head, its icon, name and line from CATEGORIES;
// Home has none, its crumb names it
test('every category has its page head, by its own key', async function () {
    const {default: categories} = await categories_of();
    const text = page_text();
    for (const item of categories) {
        assert.match(text, new RegExp(`<page-head category="${item.key}"[ :>/]`), `${item.key} has its head`);
    }
});

// A folder's path 409 px long was cut at 320 with 450 px free beside it, and on a phone an address
// lost its port: what is limited is how far a name may widen its column
test('a long name is cut where its column ends, never at a width of its own', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const rules = css.replace(/\/\*[^]*?\*\//g, '').match(/[^{}]*\{[^{}]*\}/g);
    const names = rules.filter(v => /\.dt-name-(main|line)\b[^{]*\{/.test(v));
    assert.ok(names.length > 3, `${names.length} rules`);
    assert.deepStrictEqual(names.filter(v => /[\s;{](max-)?width:/.test(v)).map(v => v.trim()), []);
    assert.ok(rules.some(v => /td:not\(\.dt-clip\):has\(\.dt-name\) \{\n {4}max-width: /.test(v)), 'the column\'s limit');
});

// How a section works and how to use it is said in Documentation, one press away: the book stands
// beside every name, at the same place, and no page folds out words of its own under its head
test('every section\'s head has the book that opens its topic, and nothing else explains it', async function () {
    const page_head = (await import(path.join(PUBLIC, 'page_head.js'))).default;
    assert.match(page_head.template, /<slot name="state"\/>\n {4}<doc-link v-if="\(category !== 'docs'\)" :topic="category" :apart="doc_apart"\/>\n {4}<p class="page-head-says"/, 'after the name and its count, before the line');
    assert.deepStrictEqual(Object.keys(page_head.components), ['doc-link']);
    assert.doesNotMatch(page_text(), /<template #how>|how_label/, 'no text folds out on a page');
    // Nothing else keeps what is typed in the config from a press that leads away
    assert.match(page_text(), /<page-head category="config" [^\n]*:doc_apart="changed"/, 'the config\'s book takes a tab of its own while there are edits');
});

// The head ends the line with a full stop of its own
test('a category\'s line is one sentence with no full stop of its own', async function () {
    const {default: categories, HOME} = await categories_of();
    for (const item of [...categories, HOME]) {
        assert.doesNotMatch(item.says, /\.$/, `${item.key}: no full stop`);
        assert.ok(item.says.length <= 100, `${item.key}: one line`);
    }
});

// The kit draws every category's table as its table card: the find box and chips inside it,
// a footer of counts, the empty state; a page that drew a bare table would fall out of the kit
test('every category\'s table is the kit\'s table card', async function () {
    const pages = ['services_pane', 'remotes_pane', 'addresses_pane', 'databases_table', 'secrets_form', 'tokens_form', 'forwards_section', 'mounts_section', 'load_tests_pane', 'volumes_pane', 'shared_folders_pane'];
    for (const name of pages) {
        const tags = fs.readFileSync(path.join(PUBLIC, `${name}.js`), 'utf8').split('\n').filter(v => v.trim().startsWith('<data-table '));
        const framed = tags.filter(v => / framed /.test(v) && v.includes(':foot="'));
        assert.strictEqual(framed.length, 1, `${name} frames its table, with a footer`);
        assert.match(framed[0], /empty_title="[^"]+"/, `${name} says what would be here`);
    }
});

// A machine's tabs and every module's list are drawn as the other pages are: each list a table
// card with a band of headers (items_view, or a module's own table marked dt-banded, or framed,
// which has that band by itself), a machine's Databases the kit's framed card, a terminal a card
// with its tabs as its head; a tab that drew a bare list would fall out of the kit, as Docker's did
test('every module\'s list and a machine\'s tabs are the kit\'s cards', function () {
    const MODULES = path.join(__dirname, '..', 'modules');
    const items_view = fs.readFileSync(path.join(PUBLIC, 'items_view.js'), 'utf8');
    assert.match(items_view, /<div class="items-view card list-card"[^>]*>/, 'a module\'s list is a card');
    assert.match(items_view, /<data-table [^\n]*class="dt-banded"/, 'its table has the band of headers');
    const tables = [];
    for (const name of fs.readdirSync(MODULES)) {
        const ui = path.join(MODULES, name, 'ui');
        if (fs.existsSync(ui) === false) {
            continue;
        }
        for (const file of fs.readdirSync(ui).filter(v => v.endsWith('.js'))) {
            const lines = fs.readFileSync(path.join(ui, file), 'utf8').split('\n').filter(v => v.trim().startsWith('<data-table '));
            tables.push(...lines.map(v => ({file: `${name}/${file}`, line: v})));
        }
    }
    for (const item of tables) {
        assert.match(item.line, /class="[^"]*\bdt-banded\b| framed /, `${item.file} draws its table with the band of headers`);
    }
    for (const name of ['databases_pane', 'remote_databases']) {
        const drawn = fs.readFileSync(path.join(PUBLIC, `${name}.js`), 'utf8').split('\n').filter(v => v.trim().startsWith('<databases-table '));
        assert.strictEqual(drawn.length, 1, `${name} draws the databases in the one table there is for them`);
        assert.match(drawn[0], /:?empty_title="/, `${name} says what would be here`);
    }
    for (const name of ['remote_shell', 'program_shell', 'service_shell']) {
        const text = fs.readFileSync(path.join(PUBLIC, `${name}.js`), 'utf8');
        const panes = text.split('\n').filter(v => /^<(terminal|article) /.test(v));
        assert.ok(panes.length > 0, `${name} draws a pane`);
        for (const line of panes) {
            assert.match(line, /class="[^"]*\bterm-card\b/, `${name}: a terminal is a card`);
        }
    }
});

// A button of the bar with no room for its words on a phone is its icon alone, never gone: with it
// would go the way to what it does
test('a phone shows every button of the bar on top, its words said of the icon', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8').replace(/\/\*[^]*?\*\//g, '');
    const hidden = css.match(/[^{}]+\{[^{}]*\bdisplay: none;[^{}]*\}/g).flatMap(v => v.slice(0, v.indexOf('{')).split(',')).map(v => v.trim());
    assert.deepStrictEqual(hidden.filter(v => v.includes('.bar-acts')), ['.bar-acts > button > svg + span'], 'only the words of a button that has an icon');
    const buttons = page_text().match(/<button (?:(?!<button )[^\n])*<\/svg><span>[^<]+<\/span><\/button>/g);
    assert.ok(buttons.length > 7, `${buttons.length} such buttons`);
    for (const button of buttons) {
        const words = /<span>([^<]+)<\/span><\/button>$/.exec(button)[1];
        assert.ok(button.slice(0, button.indexOf('<svg')).includes(` aria-label="${words}"`), `a reader of the page is told the words: ${button.slice(0, 120)}`);
    }
});

// A machine's page shows seven tabs in the bar, Shell among them as it is on a service's page: it
// was a button of the head alone. The rest are under More ▾
test('a machine\'s page shows seven tabs, the rest under More', function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const found = /const REMOTE_TABS = \[([\s\S]*?)\n\];/.exec(text);
    assert.notStrictEqual(found, null, 'the machine\'s tabs are listed');
    const main = found[1].split('\n').filter(v => v.includes('main: true')).map(v => /key: '([a-z]+)'/.exec(v)[1]);
    assert.deepStrictEqual(main, ['overview', 'services', 'databases', 'files', 'shell', 'logs', 'settings']);
});

// The head of a service's page and of a machine's took a third of a laptop's screen: a card with
// its name, its facts and its tabs, over cards that said the half of it again. It is in the bar on
// top now, one row beside its name (bar_item); so is a database's
test('the page of one thing has its state, its tabs and its buttons in the bar on top', async function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const found = /const SERVICE_TABS = \[([\s\S]*?)\n\];/.exec(text);
    assert.notStrictEqual(found, null, 'the service\'s tabs are listed');
    const keys = found[1].split('\n').filter(v => v.includes('key: ')).map(v => /key: '([a-z]+)'/.exec(v)[1]);
    assert.deepStrictEqual(keys, ['overview', 'logs', 'files', 'shell']);
    const databases_pane = (await import(path.join(PUBLIC, 'databases_pane.js'))).default;
    const pages = [
        [template_of(text, 'service_page'), /^<div id="page" :class="\{fills\}">\n {4}<bar-item :name="view\.name" :state="state_pill" :tabs="tabs" :tab="tab_now" @tab="\$emit\('tab', \$event\)">/],
        [template_of(text, 'remote_page'), /^<div id="page" :class="\{fills\}">\n {4}<bar-item :name="view\.name" :state="state_pill" :facts="facts" :tabs="tabs_shown" :more="tabs_more" :tab="tab_now" @tab="\$emit\('tab', \$event\)">/],
        [databases_pane.template, /\n {8}<bar-item :name="open_title" :state="head_pill" :facts="open_facts">/],
    ];
    for (const [page, bar] of pages) {
        assert.match(page, bar);
        assert.doesNotMatch(page, /item-card|class="tabbar"/, 'no head of its own under the bar');
    }
    const crumbs_bar = fs.readFileSync(path.join(PUBLIC, 'crumbs_bar.js'), 'utf8');
    assert.match(crumbs_bar, /<div class="page-bar">\n<div class="crumbs-bar"[^]*?\n<\/div>\n<div id="bar-item"><\/div>\n<\/div>\n`,/, 'the bar has a place for them beside the crumbs');
});

// What it runs stood on Settings, what it is given on Data, and its Overview had its newest lines,
// which its Logs have
test('a service\'s Overview is all it is, what runs and what it is given, and none of its lines', function () {
    const overview = template_of(fs.readFileSync(path.join(PUBLIC, 'service_overview.js'), 'utf8'), 'service_overview');
    assert.match(overview, /<service-form v-else /);
    assert.match(overview, /<service-variables v-if=/);
    assert.doesNotMatch(overview, /newest lines|svc-tail/);
});

// The files and a shell are of what runs on a machine: a program's always, an image's inside its
// container, while there is one
test('every service has its Overview and its Logs, and opens on the first where it has not the tab picked', async function () {
    const service_tab_allowed = (await import(path.join(PUBLIC, 'service_tab_allowed.js'))).default;
    const service_tab_of = (await import(path.join(PUBLIC, 'service_tab_of.js'))).default;
    const program = {type: 'shell', phase: 'stopped'};
    const image = {type: 'docker', phase: 'running'};
    const stopped = {type: 'docker', phase: 'stopped'};
    const folder = {type: 'files', phase: 'running'};
    const app = {type: 'external', phase: 'running'};
    const tabs = ['overview', 'logs', 'files', 'shell'];
    assert.deepStrictEqual(tabs.filter(v => service_tab_allowed(program, v)), tabs);
    assert.deepStrictEqual(tabs.filter(v => service_tab_allowed(image, v)), tabs);
    for (const view of [stopped, folder, app]) {
        assert.deepStrictEqual(tabs.filter(v => service_tab_allowed(view, v)), ['overview', 'logs'], view.type);
    }
    assert.deepStrictEqual([service_tab_of(program, 'shell'), service_tab_of(stopped, 'shell'), service_tab_of(folder, 'files'), service_tab_of(app, 'logs')], ['shell', 'overview', 'overview', 'logs']);
});

// A machine's Overview shows what no other tab of its page shows: its services are its Services
// tab, the table there and Service here in its head; its agent and its updates are Configure's
// cards, Test the link with them; its logs are its Logs tab
test('a machine\'s Overview has no table of its services, nor a card one of its tabs has', async function () {
    const overview = (await import(path.join(PUBLIC, 'remote_overview.js'))).default;
    assert.doesNotMatch(overview.template, /<services-pane|<data-table/, 'no table of its services');
    assert.strictEqual(overview.components['services-pane'], undefined);
    for (const title of ['Agent', 'Updates', 'Logs']) {
        assert.doesNotMatch(overview.template, new RegExp(`<overview-card [^>]*title="${title}"`), `no ${title} card: a tab has it`);
    }
    assert.match(overview.template, /<overview-card v-if="\(view\.machine !== null\)" icon="monitor" title="Machine">/, 'the machine\'s own card stays');
    const card = (await import(path.join(PUBLIC, 'overview_card.js'))).default;
    assert.deepStrictEqual(card.props, ['icon', 'title'], 'a card leads to no tab: the tab is the place');
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const page = template_of(text, 'remote_page');
    assert.match(page, /<article v-else-if="\(tab_now === 'services'\)" id="detail" class="list"><services-pane /, 'the Services tab keeps the table');
    assert.match(page, /\$emit\('create', view\.name\)[^\n]*Service here/, 'Service here stays in the head');
    const configure = template_of(text, 'remote_configure');
    assert.match(configure, /<button type="button" class="link" @click="link_test_open = true">Test the link<\/button>/, 'Test the link is on Configure\'s Agent card');
    assert.match(configure, /<link-test-panel v-if=/, 'and its test opens there');
    for (const fact of ['Node', 'Runs as', 'Root half']) {
        assert.match(configure, new RegExp(`<dt>${fact}</dt>`), `${fact} moved to Configure's Agent card`);
    }
    assert.match(configure, /<p v-else-if="\(updates\.pending === null\)" class="muted">How many updates wait is not known/, 'Configure says a count apt did not give');
    assert.match(configure, /\{\{ held_said \}\}/, 'and what Ubuntu holds back');
});

// A page's template as serviceman.js has it
function template_of(text, name)
{
    const found = new RegExp(`\\nconst ${name} = \\{\\n    template: \`\\n([\\s\\S]*?)\\n\`,`).exec(text);
    assert.notStrictEqual(found, null, `${name} has its template`);
    return found[1];
}

// A machine's page scrolled with its head, which folded into a slim row over it. The bar stays: a
// page scrolls under it, and nothing folds. A tab that fills the height (a terminal, a service's
// lines) takes what is under the bar in a window of any size, and so does a file open in Files
test('a page scrolls under the bar on top, and a tab that fills the height takes what is under it', function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    for (const [name, tabs] of [['REMOTE_TABS_FILLING', ['shell']], ['SERVICE_TABS_FILLING', ['logs', 'shell']]]) {
        const filling = new RegExp(`\\nconst ${name} = \\[([^\\]]*)\\];`).exec(text);
        assert.notStrictEqual(filling, null, `${name} lists the tabs that fill`);
        assert.deepStrictEqual(filling[1].split(', ').map(v => v.replace(/'/g, '')), tabs);
    }
    assert.match(css, /\n#page:not\(\.fills\),\n\.db-browse \{\n(?: {4}[^\n]+\n)* {4}overflow-y: auto;\n {4}scrollbar-gutter: stable;\n/, 'a page scrolls itself, its scrollbar\'s room kept');
    assert.match(css, /\n#page:not\(\.fills\) > article,\n\.db-browse > article \{\n {4}overflow: visible;\n\}/, 'the pane in it does not scroll on its own');
    assert.match(css, /\n#page\.fills > #detail \{\n {4}flex: 1;\n {4}min-height: 0;\n/, 'a terminal takes what is under the bar');
    assert.match(css, /\n#page:has\(> #detail\.fm\) \{\n {4}container-type: size;\n\}\n\n#page:not\(\.fills\) > #detail\.fm:has\(> \.fm-editor\) \{\n {4}height: 100cqh;\n\}/, 'a file open in Files is as tall, and scrolls inside');
});

// The cards of a page end where its bar does: the scrollbar's own room is a part of the margin at
// the right, as wide as this browser's scrollbar is, none where it lies over the page
test('the margin at the right of what scrolls has its scrollbar in it', async function (t) {
    const {default: scroll_room} = await import(path.join(PUBLIC, 'scroll_room.js'));
    const was = globalThis.document;
    t.after(() => (globalThis.document = was));
    for (const [taken, said] of [[11, '11px'], [0, '0px']]) {
        const root = {};
        const box = {style: {}, offsetWidth: 100, clientWidth: 100 - taken, remove: () => (box.left = true)};
        globalThis.document = {createElement: () => box, body: {append: () => null}, documentElement: {style: {setProperty: (name, value) => (root[name] = value)}}};
        scroll_room();
        assert.deepStrictEqual(root, {'--scroll-room': said});
        assert.strictEqual(box.left, true, 'the box measured is taken away');
    }
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n {4}--page-end: max\(0px, calc\(var\(--page-x\) - var\(--scroll-room, 0px\)\)\);\n/);
});

// The file manager's bar and the note under it are one head, which stays at the top of what scrolls
// the list, in a window of any size, while something is ticked or asked; on a phone the bar's right
// end wraps
test('the file manager\'s bar stays in view while something is ticked, its notes with it', function () {
    const fm_css = fs.readFileSync(path.join(__dirname, '..', 'modules', 'file_manager', 'ui', 'file_manager.css'), 'utf8');
    assert.match(fm_css, /\n\.fm > \.fm-head:has\(> \.fm-bar\.picked\) \{\n {4}position: sticky;\n {4}top: \.45rem;\n/, 'under the bar on top');
    assert.match(fm_css, /\n@media \(max-width: 40rem\) \{\n[^@]*?\n    \.fm-bar \.list-right \{\n        flex-wrap: wrap;\n    \}\n/, 'a phone wraps the bar\'s right end');
    // Each bar of the file manager's, the list's and the editor's, opens a head, and every note
    // under a bar is in the head before it closes
    const lines = fs.readFileSync(path.join(__dirname, '..', 'modules', 'file_manager', 'ui', 'file_manager.js'), 'utf8').split('\n');
    const inside = new Set();
    let heads = 0;
    for (let i = 0; i < lines.length; i++) {
        const head = /^( *)<div class="fm-head">$/.exec(lines[i]);
        if (head === null) {
            continue;
        }
        heads++;
        let first = null;
        for (let j = i + 1; lines[j] !== `${head[1]}</div>`; j++) {
            inside.add(j);
            if ((first === null) && /^ *<(?!!--)/.test(lines[j])) {
                first = lines[j];
            }
        }
        assert.match(first, /^ *<div class="list-tools fm-bar[" ]/, 'the bar first in its head');
    }
    assert.strictEqual(heads, 2, 'the list\'s bar and the editor\'s');
    const notes = lines.map((v, i) => (v.includes('fm-note"') ? i : -1)).filter(v => v >= 0);
    assert.strictEqual(notes.length, 3);
    assert.deepStrictEqual(notes.filter(v => (inside.has(v) === false)), [], 'every note under a bar is in its head');
});

// The tabs under More ▾ are a machine's lesser ones: the button that opens them says the one open;
// a phone has all of them in one row that a finger moves
test('More names the tab open under it, and a phone has its tabs in the row', async function () {
    const {default: bar_item} = await import(path.join(PUBLIC, 'bar_item.js'));
    const tabs = [{key: 'overview', label: 'Overview', count: null}, {key: 'services', label: 'Services', count: 3}];
    const more = [{key: 'docker', label: 'Docker'}, {key: 'disks', label: 'Disks'}];
    const bar = component_drive(bar_item, {name: 'vps1', tabs, more, tab: 'docker'});
    assert.strictEqual(bar.more_now.label, 'Docker');
    assert.strictEqual(component_drive(bar_item, {name: 'vps1', tabs, more, tab: 'services'}).more_now, null, 'More, while the one open is in the row');
    bar.more_open = true;
    bar.click_tab('disks');
    assert.deepStrictEqual([bar.more_open, bar.emitted], [false, [['tab', 'disks']]], 'a tab picked puts the menu away');
    bar.more_open = true;
    bar.menu_away({type: 'keydown', key: 'a'});
    assert.strictEqual(bar.more_open, true);
    bar.menu_away({type: 'keydown', key: 'Escape'});
    assert.strictEqual(bar.more_open, false);

    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n\.bar-tabs > \.tab\.tab-more \{\n {4}display: none;\n\}/, 'under More on a wide window');
    assert.match(css, /\n {4}\.bar-tabs > \.tab\.tab-more \{\n {8}display: flex;\n {4}\}\n\n {4}\.bar-tabs > \.item-menu-wrap \{\n {8}display: none;\n {4}\}/, 'in the row on a phone');
});

// The bar's numbers and History are one reading: how often it is read is picked once, in History's
// own head beside the span it shows
test('how often a machine\'s numbers are read is picked in History\'s head, beside its span', function () {
    const text = page_text();
    assert.match(text, /<charts-rate-switch :view="view" :rate="rate" @rate="\$emit\('rate', \$event\)"\/>\n\s*<charts-range-switch :view="view" /);
    assert.strictEqual(text.match(/<charts-(rate|range)-switch/g).length, 2, 'each in one place');
});
