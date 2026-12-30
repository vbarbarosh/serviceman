const assert = require('assert');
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
    assert.match(page_head.template, /<\/h1>\n {12}<doc-link v-if="\(category !== 'docs'\)" :topic="category" :apart="doc_apart"\/>\n {8}<\/div>/, 'right after the name');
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

// Shell is in a machine's head alone, no tab of it: hidden there, a phone had no way to a terminal
test('a phone shows every button of a page\'s head', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const hidden = css.split('}').filter(v => /\.item-acts[^{]*\{[^{]*display: none/.test(v)).map(v => v.trim());
    assert.deepStrictEqual(hidden, []);
});

// A machine's page shows six tabs in its head's foot, as drawn; the rest are under More ▾
test('a machine\'s page shows six tabs, the rest under More', function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const found = /const REMOTE_TABS = \[([\s\S]*?)\n\];/.exec(text);
    assert.notStrictEqual(found, null, 'the machine\'s tabs are listed');
    const main = found[1].split('\n').filter(v => v.includes('main: true')).map(v => /key: '([a-z]+)'/.exec(v)[1]);
    assert.deepStrictEqual(main, ['overview', 'services', 'databases', 'files', 'logs', 'settings']);
    assert.match(text, /class="item-card"/, 'its head is the kit\'s card');
});

// The head of a service's page took a third of a laptop's screen: a card with its name, its facts
// and its tabs, over cards that said the half of it again. It is in the bar on top now, one row
// beside its name (bar_item)
test('a service\'s page has its state, its tabs and its buttons in the bar on top', function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const found = /const SERVICE_TABS = \[([\s\S]*?)\n\];/.exec(text);
    assert.notStrictEqual(found, null, 'the service\'s tabs are listed');
    const keys = found[1].split('\n').filter(v => v.includes('key: ')).map(v => /key: '([a-z]+)'/.exec(v)[1]);
    assert.deepStrictEqual(keys, ['overview', 'logs', 'files', 'shell']);
    const page = template_of(text, 'service_page');
    assert.match(page, /^<div id="page" class="one" :class="\{fills\}">\n {4}<bar-item :name="view\.name" :state="state_pill" :tabs="tabs" :tab="tab_now" @tab="\$emit\('tab', \$event\)">/);
    assert.doesNotMatch(page, /item-card|item-slim|class="tabbar"/, 'no head of its own under the bar');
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

// A component's data, computed and methods on one object, as the page reads them
function vm_of(component, fields)
{
    const vm = Object.assign((component.data === undefined) ? {} : component.data(), fields);
    for (const [key, method] of Object.entries(component.methods || {})) {
        vm[key] = method.bind(vm);
    }
    for (const [key, computed] of Object.entries(component.computed || {})) {
        Object.defineProperty(vm, key, {get: () => computed.call(vm)});
    }
    return vm;
}

// A page's template as serviceman.js has it
function template_of(text, name)
{
    const found = new RegExp(`\\nconst ${name} = \\{\\n    template: \`\\n([\\s\\S]*?)\\n\`,`).exec(text);
    assert.notStrictEqual(found, null, `${name} has its template`);
    return found[1];
}

// A machine's page scrolls as one, the crumbs and the head with it; right under its card the head
// folds into a slim row with the same tabs, which takes no room in the page. A tab that fills the
// height (a terminal) keeps the page still where the screen has room for both; Files scrolls with
// the page, a file open in it as tall as the screen under the slim row. A service's head is in the
// bar, which stays: its page scrolls under it, and nothing folds.
test('a machine\'s head folds into a slim row as the page scrolls, a service\'s stays in the bar', function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const pages = {
        remote_page: {slim: /^    <item-slim v-if="\(fills === false\)" :icon="icon" :name="view\.name" :state="state_pill" :facts="head_facts" :tabs="tabs_shown" :more="tabs_more" :tab="tab_now" @tab="\$emit\('tab', \$event\)">$/m, filling: 'REMOTE_TABS_FILLING', fills: ['shell']},
    };
    for (const [name, page] of Object.entries(pages)) {
        const template = template_of(text, name);
        assert.ok(template.startsWith('<div id="page" :class="{fills}">'), `${name} says when it fills`);
        assert.match(template, page.slim, `${name} folds its head with its own tabs`);
        const after_card = template.split('\n').slice(template.split('\n').findIndex(v => /^        <div class="tabbar">$/.test(v)));
        const next = after_card.findIndex(v => /^    <(?!\/div>|!--)/.test(v));
        assert.match(after_card[next], /^    <item-slim /, `${name}: the slim row stands right under the card`);
        const filling = new RegExp(`\\nconst ${page.filling} = \\[([^\\]]*)\\];`).exec(text);
        assert.notStrictEqual(filling, null, `${name} lists the tabs that fill`);
        assert.deepStrictEqual(filling[1].split(', ').map(v => v.replace(/'/g, '')), page.fills);
    }
    assert.match(css, /\nmain > section:has\(> #page:not\(\.fills, \.one\)\) \{\n    display: block;\n    overflow-y: auto;\n    scrollbar-gutter: stable;\n\}/, 'the section under the bar scrolls, the crumbs in it, keeping its scrollbar\'s room so the head keeps its width');
    assert.match(css, /\n#page\.one:not\(\.fills\) \{\n    overflow-y: auto;\n    scrollbar-gutter: stable;\n/, 'a service\'s page scrolls itself, under the bar that has its head');
    assert.match(css, /\n#page:not\(\.fills\) > #detail \{\n    overflow: visible;\n\}/, 'the pane does not scroll on its own');
    assert.match(css, /\nmain > section:has\(> #page:not\(\.one\) > #detail\.fm\),\n#page\.one:has\(> #detail\.fm\) \{\n    container-type: size;\n\}\n\n#page:not\(\.fills\) > #detail\.fm:has\(> \.fm-editor\) \{\n    height: calc\(100cqh - var\(--slim-h, 0px\)\);\n\}/, 'a file open in Files takes the screen under the slim row, and scrolls inside');
    assert.match(css, /\n\.item-slim \{\n    position: sticky;\n    top: 0;\n    z-index: 10;\n    height: 0;\n\}/, 'the slim row takes no room');
});

// A window under 900 px wide or 720 px tall, a phone among them, has no room for a machine's head
// and a pane that fills the rest: there a filling tab scrolls with the page too, its pane as tall
// as the section (cqh); a service's head is a row or two of the bar, and its panes take the rest at
// any size. The file manager's bar and the note under it are one head, which stays at the top of
// what scrolls the list, under the page's slim row, at every size, while something is ticked or
// asked; on a phone the bar's right end wraps.
test('on a phone a tab that fills the height scrolls with the page, the file manager\'s bar in view', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const found = /\n@media \(max-width: 900px\), \(max-height: 720px\) \{\n([\s\S]*?)\n\}\n/.exec(css);
    assert.notStrictEqual(found, null, 'a narrow window and a short one have rules of their own');
    assert.match(found[1], /^    main > section:has\(> #page\.fills:not\(\.one\)\) \{\n        container-type: size;\n        display: block;\n        overflow-y: auto;\n        scrollbar-gutter: stable;\n    \}$/m, 'the section scrolls, keeping its scrollbar\'s room, and the panes are measured by it');
    assert.match(found[1], /^    #page\.fills:not\(\.one\) > #detail \{\n        height: 100cqh;\n    \}$/m, 'a terminal takes the screen');
    assert.match(css, /\n#page\.one\.fills > #detail \{\n    flex: 1;\n    min-height: 0;\n\}/, 'a service\'s lines and its terminal take what is under the bar');
    const fm_css = fs.readFileSync(path.join(__dirname, '..', 'modules', 'file_manager', 'ui', 'file_manager.css'), 'utf8');
    assert.match(fm_css, /\n\.fm > \.fm-head:has\(> \.fm-bar\.picked\) \{\n    position: sticky;\n    top: calc\(var\(--slim-h, 0px\) \+ \.45rem\);\n/, 'the bar stays in view while something is ticked, at every size, under the slim row');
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

// The slim row says the state in its first word and Memory short; it shows once the mark under
// the head has passed the top of the page that scrolls, and folds its tabs where they do not fit
test('the slim row docks once the head is gone, and folds tabs that do not fit', async function () {
    const item_slim = (await import(path.join(PUBLIC, 'item_slim.js'))).default;
    const tabs = [{key: 'overview', label: 'Overview', count: null}, {key: 'services', label: 'Services', count: 3}];
    const more = [{key: 'docker', label: 'Docker'}, {key: 'disks', label: 'Disks'}];
    const slim = vm_of(item_slim, {icon: '', name: 'vps1', state: {tone: 'run', text: 'online · up 41d 0s'}, facts: [], tabs, more, tab: 'docker'});
    assert.strictEqual(slim.word, 'online');
    assert.strictEqual(slim.label_short('Memory'), 'Mem');
    assert.strictEqual(slim.label_short('CPU'), 'CPU');
    assert.deepStrictEqual(slim.tabs_all.map(v => v.key), ['overview', 'services', 'docker', 'disks']);
    assert.strictEqual(slim.tab_now.label, 'Docker', 'the folded button names the tab open');
    assert.strictEqual(slim.more_now.label, 'Docker', 'More ▾ names the tab open under it');
    assert.strictEqual(vm_of(item_slim, {state: {tone: 'bad', text: 'not connected'}}).word, 'not connected');

    slim.refresh_shown([{isIntersecting: true, boundingClientRect: {top: 300}, rootBounds: {top: 52}}]);
    assert.strictEqual(slim.shown, false, 'the head in sight');
    slim.refresh_shown([{isIntersecting: false, boundingClientRect: {top: 51}, rootBounds: {top: 52}}]);
    assert.strictEqual(slim.shown, true, 'the head scrolled away');
    slim.menu = 'more';
    slim.refresh_shown([{isIntersecting: false, boundingClientRect: {top: 1200}, rootBounds: {top: 52}}]);
    assert.strictEqual(slim.shown, false, 'a head below the window is not gone');
    assert.strictEqual(slim.menu, '', 'its menu goes with it');

    slim.$refs = {room: {clientWidth: 300}, need: {offsetWidth: 546}};
    slim.refresh_fold();
    assert.strictEqual(slim.fold, true, 'too narrow: one button');
    slim.$refs.room.clientWidth = 546;
    slim.refresh_fold();
    assert.strictEqual(slim.fold, false, 'room enough: the tabs');

    // Its height is the page's, for a bar that sticks under it
    const said = {};
    slim.page = {style: {setProperty: (name, value) => (said[name] = value)}};
    slim.$refs.bar = {offsetHeight: 53};
    slim.refresh_height();
    assert.deepStrictEqual(said, {'--slim-h': '53px'});
});

// The slim row carries the head's one switch, the rate, and never History's span: scrolled away
// or not, the machine's head reads at one rate and picks no span
test('the slim row carries the head\'s rate, never History\'s span', function () {
    const page = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const slim = /<item-slim [^>]*>\n\s*(<[^\n]*)\n\s*<\/item-slim>/.exec(page);
    assert.ok(slim !== null, 'the slim row holds one element');
    assert.match(slim[1], /^<charts-rate-switch v-if="charts_able" :view="view" :rate="charts_rate" @rate="charts_rate_pick"\/>$/);
    assert.doesNotMatch(page, /<charts-switch|<charts-range-switch/, 'the span is History\'s alone');
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.doesNotMatch(css, /\.charts-switch\.compact/, 'no compact switch is left');
});
