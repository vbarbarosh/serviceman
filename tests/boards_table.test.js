const assert = require('assert');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Boards is a table, as drawn: a board's row says its apps, or why it is not answered, and its state
test('Boards: a row per board, published, a draft, or on a machine away', async function () {
    const pane = (await import(path.join(PUBLIC, 'boards_pane.js'))).default;
    const state = {services: [{name: 'site', title: ''}, {name: 'grafana', title: ''}, {name: 'shop', title: 'Shop'}, {name: 'notes', title: ''}], remotes: [{name: 'vps1', phase: 'online', left_at: null}, {name: 'desktop', phase: 'offline', left_at: null}]};
    const self = Object.assign({state}, pane.methods);
    self.apps = pane.computed.apps.call(self);
    const home = board_row(pane, self, {name: 'home', machines: ['vps1'], apps: ['site', 'grafana', 'shop', 'notes']});
    assert.deepStrictEqual([home.line, home.kind, home.pill.text, home.apps_said], ['site, grafana, Shop +1', 'published', 'published', '4 apps']);
    const draft = board_row(pane, self, {name: 'new', machines: [], apps: ['site']});
    assert.deepStrictEqual([draft.line, draft.kind, draft.pill.text, draft.apps_said], ['site', 'draft', 'draft', '1 app']);
    const away = board_row(pane, self, {name: 'family', machines: ['desktop'], apps: []});
    assert.deepStrictEqual([away.line, away.tone, away.kind, away.pill.text], ['desktop offline', 'bad', 'needs', 'machine offline']);
});

// A board opens in a browser on a machine it is published on and nowhere else: its address is a
// link to it, and so is Open, in its row's menu and on its page: what a click on either opens is
// told by the machines beside it, a line each, and in both links' titles
test('Boards: a board\'s address and Open lead to it, and say on which machines it opens', async function () {
    const pane = (await import(path.join(PUBLIC, 'boards_pane.js'))).default;
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const boards = [
        {name: 'home', machines: ['laptop'], apps: [], port: 3000},
        {name: 'office', machines: ['desktop', 'vps1'], apps: [], port: 8080},
        {name: 'all', machines: ['laptop', 'desktop', 'vps1'], apps: [], port: 3000},
        {name: 'draft', machines: [], apps: [], port: 3000},
    ];
    const state = {boards, services: [], remotes: ['laptop', 'desktop', 'vps1'].map(v => ({name: v, phase: 'online', left_at: null}))};

    // The links of the list, or of a board's page, which is drawn apart from it
    async function links_of(at) {
        const drawn = {};
        page_under.back_to(at);
        const list = await renderToString(createSSRApp(pane, {state}), drawn);
        const html = (at.length === 0) ? list : drawn.teleports['#page-under'];
        return Array.from(html.matchAll(/<a[^>]* href="([^"]*)"[^>]* target="_blank"[^>]*>(.*?)<\/a>/g)).map(v => `${v[2].replace(/<\/?span>/g, '')}: ${v[1]}`);
    }
    assert.deepStrictEqual(await links_of([]), ['home.localhost: http://home.localhost:3000/', 'office.localhost: http://office.localhost:8080/', 'all.localhost: http://all.localhost:3000/']);
    const opens = [];
    for (const board of boards) {
        opens.push((await links_of([board.name])).join(', '));
    }
    page_under.back_to([]);
    assert.deepStrictEqual(opens, [
        'Open ↗: http://home.localhost:3000/, http://home.localhost:3000/: http://home.localhost:3000/',
        'Open ↗: http://office.localhost:8080/, http://office.localhost:8080/: http://office.localhost:8080/',
        'Open ↗: http://all.localhost:3000/, http://all.localhost:3000/: http://all.localhost:3000/',
        '',
    ]);
    const html = await renderToString(createSSRApp(pane, {state}));
    assert.ok(html.includes('<span class="value-line">laptop</span><span class="value-line">desktop</span><span class="value-line">vps1</span>'), 'each machine on a line of its own');
    assert.ok(html.includes('title="Only on desktop, vps1"'));
});

// A board's row as the Boards page makes it
function board_row(pane, self, board)
{
    return pane.methods.row_of.call(self, Object.assign({port: 3000}, board));
}
