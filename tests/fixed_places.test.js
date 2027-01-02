const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');

// The values of a page are read every second or two. A column as wide as what it says moved every
// column beside it with each of them: "9%" and "10%" stood in two places
test('every column of a table has a width of its own, but the one that takes what they leave', function () {
    const tables = column_lists();
    assert.ok(tables.length > 30, `${tables.length} tables`);
    for (const {file, rows} of tables) {
        const free = rows.filter(v => (/ room: \d/.test(v) === false));
        assert.ok(free.length > 0, `${file}: one takes what the others leave`);
        assert.ok(free.filter(v => (/ clip: true/.test(v) === false)).length < 2, `${file}: ${free.join('\n')}`);
        assert.doesNotMatch(free.join('\n'), / align: 'right'/, `${file}: figures have a width`);
    }
});

test('a table\'s columns are as wide as their rooms, whatever its rows say', async function () {
    const data_table = await page_file('data_table');
    const columns = [{key: 'name', label: 'Name'}, {key: 'cpu', label: 'CPU', room: 7, align: 'right'}, {key: 'state', label: 'Status', room: 22}];
    async function cols_of(rows) {
        const html = await renderToString(createSSRApp(data_table, {columns, rows, row_key: 'name'}));
        return /<colgroup>.*?<\/colgroup>/s.exec(html)[0].replace(/<!--.*?-->/g, '').match(/<col[^g>]*>/g);
    }
    const small = await cols_of([{name: 'a', cpu: '9%', state: 'up'}]);
    assert.deepStrictEqual(small, ['<col style="">', '<col style="width:calc(7ch + var(--cell-pad));">', '<col style="width:calc(22ch + var(--cell-pad));">']);
    assert.deepStrictEqual(await cols_of([{name: 'a long name', cpu: '1,600%', state: 'restarting'}, {name: 'b', cpu: '', state: ''}]), small);
});

// Nine tabs went as a remote did, and came back a moment later: Logs was under the pointer that
// was over Files
test('a remote\'s tabs stand in one place while it is away, disabled', async function () {
    const remote_tabs_of = await page_file('remote_tabs_of');
    const tabs = [{key: 'overview'}, {key: 'files', online: true}, {key: 'logs'}, {key: 'docker', online: true}, {key: 'install', online: false}];
    const online = remote_tabs_of({phase: 'online', linked_once: true}, tabs);
    const away = remote_tabs_of({phase: 'offline', linked_once: true}, tabs);
    assert.deepStrictEqual(online.map(tab_said), ['overview', 'files', 'logs', 'docker']);
    assert.deepStrictEqual(away.map(tab_said), ['overview', 'files -', 'logs', 'docker -', 'install'], 'what comes is last');
    assert.deepStrictEqual(remote_tabs_of({phase: 'offline', linked_once: false}, tabs).map(tab_said), ['install', 'files -', 'logs', 'docker -'], 'never here yet: Install is the first');
});

test('a service\'s tabs stand in one place as it starts and stops, disabled', async function () {
    const service_tabs_of = await page_file('service_tabs_of');
    const tabs = ['overview', 'logs', 'settings', 'files', 'data', 'shell'].map(v => ({key: v}));
    function said(view) {
        return service_tabs_of(Object.assign({phase: 'running', root: null, socket: null}, view), tabs).map(tab_said);
    }
    assert.deepStrictEqual(said({type: 'docker'}), ['overview', 'logs', 'settings', 'files', 'data', 'shell']);
    assert.deepStrictEqual(said({type: 'docker', phase: 'stopped'}), ['overview', 'logs', 'settings', 'files -', 'data', 'shell -']);
    assert.deepStrictEqual(said({type: 'external'}), ['logs', 'settings', 'data'], 'what it never has is not there');
});

// Files of a remote whose network failed for three seconds was its Overview after them
test('a tab open as its remote goes away stays open', function () {
    const text = page_text('serviceman');
    const remote_tab_allowed = function_of(text, 'remote_tab_allowed', 'machine_is_new');
    const keys = [...text.slice(text.indexOf('\nconst REMOTE_TABS = ['), text.indexOf('\n];', text.indexOf('\nconst REMOTE_TABS = ['))).matchAll(/\{key: '([a-z]+)', label: '[^']+', main: (?:true|false), online: true,/g)].map(v => v[1]);
    assert.ok(keys.length > 5, keys.join());
    function is_new(view) {
        return view.linked_once === false;
    }
    for (const key of [...keys, 'overview', 'shell']) {
        assert.strictEqual(remote_tab_allowed(is_new)({phase: 'offline', linked_once: true}, key), true, key);
        assert.strictEqual(remote_tab_allowed(is_new)({phase: 'offline', linked_once: false}, key), false, `${key}: never here yet`);
    }
    assert.strictEqual(remote_tab_allowed(is_new)({phase: 'online', linked_once: true}, 'install'), false);
});

// Start and Stop take turns in one place, and a button that cannot be pressed now waits in its own
test('a head\'s buttons do not go as the state does: they are disabled', function () {
    const text = page_text('serviceman');
    const remote_acts = /<div class="item-side">[\s\S]*?<span class="item-menu-wrap">/.exec(text)[0];
    assert.deepStrictEqual(buttons_of(remote_acts), ['v-if="(is_new === false)" Shell', 'v-if="(is_new === false)" Service', 'v-else Install agent'], 'one that was never here has Install alone');
    assert.match(remote_acts, / :disabled="\(view\.phase !== 'online'\)" @click="\$emit\('tab', 'shell'\)"/);

    const service_acts = /<template v-if="driven">\n[\s\S]*?\n *<\/template>/.exec(text.slice(text.indexOf('<div class="item-acts">')))[0];
    assert.deepStrictEqual(buttons_of(service_acts), ['v-if="(acts === \'stopped\')" Start', 'v-else Stop', 'Restart']);
    assert.strictEqual(service_acts.split(' :disabled="').length, 4, 'each waits in its place');
    assert.strictEqual(service_acts.split('<span data-words="Start Stop">').length, 3, 'one place, as wide as either word');
});

// What was wrong went first: a service that failed for a minute moved every row above it, twice
test('a list stands by name or as written, never by the state of its rows', async function () {
    const networking_pane = await page_file('networking_pane');
    for (const name of ['health_pane', 'home_pane', 'networking_pane', 'remotes_pane', 'services_pane']) {
        assert.doesNotMatch(page_text(name), /\brank\[/, name);
    }
    assert.match(page_text('health_pane'), / :rows="area\.rows"/);
    assert.ok(networking_pane.computed.rules !== undefined);
    const docker = fs.readFileSync(path.join(ROOT, 'modules', 'docker', 'ui', 'docker.js'), 'utf8');
    assert.match(docker, /\n {16}group\.containers\.sort\(\(a, b\) => a\.name\.localeCompare\(b\.name\)\);\n/);
});

// A bar over the page moved all of it down as a problem came, and back as it went
test('a problem has its place in the top bar, and moves no page', function () {
    const text = page_text('serviceman');
    const header = /\n<header[\s\S]*?\n<\/header>/.exec(text)[0];
    assert.match(header, /id="problems-bar"/);
    assert.strictEqual(text.split('id="problems-bar"').length, 2, 'and in no other');
    assert.match(rule_of('#problems-bar'), /\n {4}height: 32px;/);
});

// The first byte made a line more of it, and moved the form under it
test('traffic has its two lines before the first byte too', async function () {
    for (const name of ['forwards_section', 'mounts_section']) {
        const {through_lines} = (await page_file(name)).methods;
        assert.deepStrictEqual([{total: 0}, {open: 1, total: 2, bytes_sent: 1, bytes_back: 1}].map(v => through_lines(v).length), [2, 2], name);
    }
});

// The box of the newest lines grew with each of them, and moved what is under it
test('the newest lines of a service have room for all there can be', function () {
    const kept = Number(/\nconst SAID_LINES = (\d+);/.exec(fs.readFileSync(path.join(ROOT, 'src', 'main', 'src', 'helpers', 'view_from_service.js'), 'utf8'))[1]);
    const rule = rule_of('.svc-tail');
    const line = Number(/\n {4}line-height: ([\d.]+);/.exec(rule)[1]);
    const room = Number(/\n {4}min-height: calc\(([\d.]+)em \+ 28px\);/.exec(rule)[1]);
    assert.ok(Math.abs(room - kept*line) < .01, `${kept} lines of ${line}em in ${room}em`);
});

// A word in bold is wider, a sorted header had no room for its arrow, and the screen's card took a
// row of its own as its picture came: each press moved what stood beside it
test('what a press marks takes no more room than before', function () {
    for (const [selector, file] of [['.seg button.on', 'src/main/public/serviceman.css'], ['header nav a.now', 'src/web-terminal/public/web_terminal.css']]) {
        assert.doesNotMatch(rule_of(selector, file), /\n {4}(?:border|font|margin|padding)/, selector);
    }
    assert.match(rule_of('.dbr-arrow', 'modules/data_browser/ui/data_browser.css'), /\n {4}display: inline-block;\n {4}width: 2ch;/);
    assert.match(rule_of('.svc-foot-change b'), /\n {4}display: inline-block;\n {4}min-width: 5\.5em;/, 'one change and two');
    assert.match(page_text('serviceman'), /<section class="card cfg-card">\n *<div class="card-head cfg-head">\n *<h2>.*<\/span>Screen<\/h2>/);
});

// Every list of a table's columns in the page's files, the modules' and the manifests items-view
// draws: [{file, rows: ["{key: 'name', label: 'Name'},", …]}, …]
function column_lists()
{
    const modules = path.join(ROOT, 'modules');
    const drawn = fs.readdirSync(modules).filter(v => fs.existsSync(path.join(modules, v, 'ui'))).flatMap(v => module_files(path.join(modules, v)));
    const out = [];
    for (const file of scripts_in(PUBLIC).concat(drawn)) {
        for (const [, body] of fs.readFileSync(file, 'utf8').matchAll(/\[\n((?: *\{key: '[^\n]*\},?\n)+) *\]/g)) {
            const rows = body.trim().split('\n').map(v => v.trim());
            const is_table = rows.some(v => /\b(?:align|clip|fold|hide|phone|sort|wraps): /.test(v)) && (rows.some(v => /\b(?:icon|main|unit): /.test(v)) === false);
            if (is_table) {
                out.push({file: path.relative(ROOT, file), rows});
            }
        }
    }
    return out;
}

// A module's page, and its manifest where items-view draws what that says
function module_files(folder)
{
    const pages = scripts_in(path.join(folder, 'ui'));
    const is_drawn = pages.some(v => fs.readFileSync(v, 'utf8').includes('<items-view'));
    return pages.concat(is_drawn ? scripts_in(path.join(folder, 'server')).filter(v => v.endsWith('_manifest.js')) : []);
}

function scripts_in(folder)
{
    return fs.readdirSync(folder).filter(v => v.endsWith('.js')).map(v => path.join(folder, v));
}

// A function of a page's file which the file does not export, made with one helper of its own:
// function_of(text, 'name', 'helper')(helper) is the function
function function_of(text, name, helper)
{
    const from = text.indexOf(`\nfunction ${name}(`);
    return new Function(helper, `${text.slice(from, text.indexOf('\n}\n', from) + 3)}\nreturn ${name};`);
}

// The buttons of a part of a template, each by the condition it is there on and its words
function buttons_of(template)
{
    return [...template.matchAll(/<button (v-(?:if="[^"]*"|else) )?[^]*?<\/button>/g)].map(v => `${v[1] || ''}${v[0].replace(/<[^>]*>/g, '').trim()}`);
}

// A tab by its key, a disabled one with a dash after it
function tab_said(tab)
{
    return tab.disabled ? `${tab.key} -` : tab.key;
}

// The first rule of a stylesheet, the page's unless another is named, for that selector alone
function rule_of(selector, file = 'src/main/public/serviceman.css')
{
    const css = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const from = css.indexOf(`\n${selector} {\n`);
    assert.notStrictEqual(from, -1, selector);
    return css.slice(from, css.indexOf('\n}\n', from) + 3);
}

function page_text(name)
{
    return fs.readFileSync(path.join(PUBLIC, `${name}.js`), 'utf8');
}

async function page_file(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}
