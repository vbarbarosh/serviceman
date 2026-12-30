const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const MODULES = path.join(__dirname, '..', 'modules');
const SECTIONS = ['machines', 'files', 'terminals', 'apps', 'forwards'];

// Every kind of page had a head of its own: one row with everything in it, a card, or a name
// alone in the bar. The name is drawn in one place, so a page can have no other head
test('every page has its name in the head on top, and no other', function () {
    const files = pages_read();
    assert.deepStrictEqual(files.filter(v => /<h1[\s>]/.test(v.text)).map(v => v.name), ['page_top.js']);
    assert.deepStrictEqual(files.filter(v => /class="[^"]*\b(item-card|item-top|dt-page-name)\b/.test(v.text)).map(v => v.name), []);
});

test('the head is the same on every page: where you are, a picture, a name, how it stands and its buttons, a line', async function () {
    const {html} = await drawn('page_top', {category: 'tokens', trail: [{label: 'Laptop', to: null}], title: 'Laptop', tile: tile_of({hue: 35})});
    const order = ['class="crumbs-bar"', 'class="page-tile"', '<h1 class="page-name"', 'id="head-state"', 'id="head-acts"', 'id="head-says"', 'id="head-facts"', 'id="head-tabs"'].map(v => html.indexOf(v));
    assert.ok(order.every(v => (v > 0)), order.join(' '));
    assert.deepStrictEqual(order, order.slice().sort((a, b) => (a - b)));
    assert.match(html, />Home<\/button>.*>Tokens<\/button>.*<span class="crumb-here" aria-current="page" title="Laptop">Laptop<\/span>/s);
});

// On a monitor 5000 px wide the buttons stood in one end of the room and the name in the other. What
// is pushed to the end of its row is in a box with a width of its own, or a chart's axis
test('a name and its buttons stand together, however wide the window', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8').replace(/\/\*[^]*?\*\//g, '');
    const pushed = css.match(/[^{}]+\{[^{}]*\}/g).filter(v => /margin-left: auto;|justify-content: (space-between|flex-end|end);/.test(v)).map(v => v.slice(0, v.indexOf('{')).trim());
    assert.deepStrictEqual(pushed.filter(v => /page-(bar|head)|head|bar-acts|\.list-acts|\.dt-|\.card\b|\.item-/.test(v)), [
        '.fold-room > table.dt-framed > tbody > tr > td.dt-ph-name > .dt-ph-spacer',
        '.line-detail-head',
    ], 'a phone\'s card, and the panel of one line of a log');
});

// What is open under a list has the head for itself: the list's own buttons would act on what is
// not on the screen
test('only the page open fills in the head', async function (t) {
    const page_under = await module_of('page_under');
    const head_fill = await module_of('head_fill');
    const page = {
        components: {'head-fill': head_fill},
        template: `
            <head-fill says="Keys for the API"><template #acts><button>New token</button></template></head-fill>
            <head-fill :at="['k3v9']" says="used 2h ago" tone="bad"><template #acts><button>Change…</button></template></head-fill>
        `,
    };
    t.after(() => page_under.back_to([]));
    const seen = [];
    for (const at of [[], ['k3v9'], ['k3v9', 'change']]) {
        const heads = {};
        page_under.back_to(at);
        await renderToString(createSSRApp(page), heads);
        seen.push(words_of(heads.teleports));
    }
    assert.deepStrictEqual(seen, [
        {'#head-acts': 'New token', '#head-says': 'Keys for the API'},
        {'#head-acts': 'Change…', '#head-says': 'used 2h ago'},
        {},
    ]);
});

// The head of some pages had a line and of others none, so what stood under it began higher or lower
test('every page has a line under its name', function () {
    const files = pages_read();
    const heads = [
        ...tags_of(files, /<(bar-item|step-frame) [^\n]*/g, /\s:?says="/),

        // A list whose rows open no page gives its rows no line
        ...tags_of(files, /<(data-table|items-view) [^\n]*\s:under="[^\n]*/g, /\s:says_of="/),

        // A form open under a list says its own, in its frame, and a doc in the head it fills in
        ...tags_of(files, /<under-page (?:(?! :?says=")[^\n])*(\/>|>\n[^]*?<\/under-page>)/g, /\slost( |\/)|<(step-frame|head-fill) /, v => inner_of(files, v)),
    ];
    assert.deepStrictEqual(heads.filter(v => (v.says === false)).map(v => `${v.name}: ${v.tag.slice(0, 90)}`), []);
    assert.ok(heads.length > 70, `${heads.length} are found`);
});

// A line of several rows, red in a box as an alert is, made that page's head taller than the others
test('the head is as tall with a long line, a red one or none', function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n\.page-head-says \{\n[^}]*overflow: hidden;\n[^}]*line-height: 18px;\n[^}]*text-overflow: ellipsis;\n[^}]*white-space: nowrap;\n\}/);
    assert.match(css, /\n\.page-head-says\.bad \{\n {4}padding: 0;\n {4}background: none;\n[^}]*white-space: nowrap;\n\}/);
    assert.match(css, /\n#head-says \{\n {4}min-height: 18px;\n\}/);
});

// What an address names is gone or never was: no line comes for it, and the room kept for one left
// its name off the middle of its picture
test('the name of a page with nothing to show stands in the middle', async function () {
    const lines = [false, true].map(v => drawn('page_top', {category: 'tokens', trail: [], title: 'k3v9', tile: tile_of({}), lost: v}));
    assert.deepStrictEqual((await Promise.all(lines)).map(v => /class="[^"]*\bno-line\b/.test(v.html)), [false, true]);
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n\.page-head\.no-line #head-says:empty \{\n {4}display: none;\n\}/);
});

// "running · 4m 8s" grew and shrank with the seconds, and Stop and Restart moved with it
test('the buttons do not move with the time a thing has been up', async function () {
    const pill_since = await module_of('pill_since');
    assert.deepStrictEqual(pill_since('run', 'running', 248000), {tone: 'run', text: 'running · 4m', title: 'running · 4m 8s'});
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n#head-state \.st-pill-rest \{\n[^}]*min-width: 4\.8ch;/, 'from 9m to 10m neither');
});

// A red band came under the header the moment something failed, and every page moved down 32 px
// under the pointer
test('what is wrong is said in the header, and nothing on the page moves for it', async function () {
    const app = await component_from_file('serviceman.js', 'app');
    const header = app.template.slice(app.template.indexOf('<header>'), app.template.indexOf('</header>'));
    assert.match(header, /<div v-if="\(problems_unseen\.length > 0\)" id="problems-bar">/);
    assert.match(app.template, /<\/header>\n<main /);
});

test('the picture of a page: an app\'s letter, a machine as Home draws it, the sign of its page for the rest', async function () {
    const page_tile = await module_of('page_tile');
    const name_hue = await module_of('name_hue');
    const categories = await module_of('categories');
    const group_hues = await module_of('group_hues');
    const tokens = categories.find(v => v.key === 'tokens');
    const state = {health: null, now: 0};
    const laptop = {name: 'laptop', kind: 'laptop', phase: 'online', work: 'idle', unanswered: null};
    const none = {service: null, remote: null, icon: '', state};
    assert.deepStrictEqual(page_tile({...none, category: 'tokens'}), {icon: tokens.icon, letter: '', hue: group_hues[tokens.group], machine: null});
    const app = page_tile({...none, category: 'services', service: {name: 'notes', title: 'éclair'}});
    assert.deepStrictEqual([app.letter, app.hue], ['É', name_hue('notes')]);
    assert.deepStrictEqual(page_tile({...none, category: 'remotes', remote: laptop}).machine, {kind: 'laptop', light: 'green', work: 'idle'});

    // A container of its Docker is no machine: the tab's sign, not the drawing
    const container = page_tile({...none, category: 'remotes', remote: laptop, icon: '<path d="M3 12h18"/>'});
    assert.deepStrictEqual([container.machine, container.icon], [null, '<path d="M3 12h18"/>']);
});

test('the light of a machine is the same on Home and in its head', async function () {
    const machine_light = await module_of('machine_light');
    const remote = {name: 'vps1', phase: 'online', unanswered: null, left_at: null};
    const health = {areas: [{key: 'machines', rows: [{remote: 'vps1', checks: [{key: 'disk', label: 'Disk', state: 'bad', text: '3% free'}]}]}]};
    const slow = {ms: 9000, heard_ms: 100, method: 'files_list', carrying: null};
    assert.deepStrictEqual([
        machine_light(remote, null, 0),
        machine_light(remote, health, 0),
        machine_light({...remote, unanswered: slow}, null, 0),
        machine_light({...remote, phase: 'offline', left_at: 5}, health, 0),
    ], ['green', 'red', 'amber', 'dark']);
    assert.match((await module_of('home_pane')).methods.machine_cell.toString(), /light: machine_light\(remote, this\.state\.health, this\.state\.now\)/);
});

// A token's page was a list of text: a sentence under a sentence, nothing for the eye to hold on
// to. A cell for each section now, all of them always, so each is found where it was on the last one
test('a token\'s page has a cell for each section, faint where it has no right', async function () {
    const [reads, some] = [['files_read', 'apps_read'], ['status']].map(v => drawn('token_cells', {token: token_of({rights: v, folders: ['/srv']})}));
    assert.deepStrictEqual(cells_of((await reads).html), [
        ['Machines', 'None', true],
        ['Files', 'Read', false],
        ['Terminals', 'None', true],
        ['Apps', 'Read', false],
        ['Forwards', 'None', true],
    ]);

    // A part of a level has a word of its own, and what it is under it
    assert.deepStrictEqual(cells_of((await some).html).slice(0, 2), [['Machines', 'Some', false], ['Files', 'None', true]]);
});

// Each file of the page's own and of its modules' pages: {name, text}
function pages_read()
{
    const folders = [PUBLIC, ...fs.readdirSync(MODULES).map(v => path.join(MODULES, v, 'ui')).filter(v => fs.existsSync(v))];
    const files = folders.flatMap(v => fs.readdirSync(v).map(vv => path.join(v, vv)));
    return files.filter(v => v.endsWith('.js')).map(v => ({name: path.basename(v), text: fs.readFileSync(v, 'utf8')}));
}

// The tags of a kind in the files, {name, tag, says}, `says` whether one holds its line, looked for
// in what `reads` makes of it
function tags_of(files, re_tag, re_says, reads = String)
{
    return files.flatMap(v => (v.text.match(re_tag) || []).map(vv => ({name: v.name, tag: vv, says: re_says.test(reads(vv))})));
}

// A tag's text with that of the components in it, each in a file of its name
function inner_of(files, body)
{
    const names = (body.match(/<[a-z]+(-[a-z]+)+/g) || []).map(v => `${v.slice(1).replaceAll('-', '_')}.js`);
    return [body, ...files.filter(v => names.includes(v.name) && (v.name !== 'under_page.js')).map(v => v.text)].join('\n');
}

async function module_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// Each cell of a token's page: its section, its level, and whether it is faint
function cells_of(html)
{
    return html.match(/<div class="[^"]*"><dt>.*?<\/dt>/gs).map(v => [/<b>(.*?)<\/b>/.exec(v)[1], words_of({v: v.slice(v.indexOf('</b>'))}).v, v.startsWith('<div class="none">')]);
}

// A component as the page draws it with these props, and what it drew in the head
async function drawn(name, props)
{
    const heads = {};
    const html = await renderToString(createSSRApp(await module_of(name), props), heads);
    return {html, heads: heads.teleports};
}

function tile_of(given)
{
    return Object.assign({icon: '<path d="M1 1"/>', letter: '', hue: 210, machine: null}, given);
}

function token_of(given)
{
    return Object.assign({id: 'k3v9', label: 'Laptop', remotes: ['*'], rights: [], folders: [], services: []}, given);
}

// The words of each part, those with none left out
function words_of(parts)
{
    const out = {};
    for (const [key, html] of Object.entries(parts || {})) {
        const words = html.replace(/<!--.*?-->/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (words !== '') {
            out[key] = words;
        }
    }
    return out;
}
