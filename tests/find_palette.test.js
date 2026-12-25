const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

const STATE = {
    services: [
        {name: 'notes', title: 'Notes', type: 'shell', phase: 'running', remotes: ['laptop'], publish: {hosts: ['notes.localhost']}},
        {name: 'my_shop', title: '', type: 'shell', phase: 'stopped', remotes: ['vps1'], publish: {hosts: ['shop.example.com']}},
    ],
    remotes: [
        {name: 'laptop', title: '', phase: 'online', tags: [], latency_ms: null},
        {name: 'vps1', title: 'Falkenstein', phase: 'online', tags: [], latency_ms: null},
    ],
    boards: [
        {name: 'apps', machines: ['laptop', 'vps1'], apps: ['notes', 'my_shop'], port: 3000},
        {name: 'family', machines: [], apps: [], port: 4461},
    ],
};

// A board is found by what is typed in a browser to open it or an app on it, by an app, by a
// machine, or by the word alone, and says where it is published; its hit opens the board's page
test('the search: a board by its address, an app on it, a machine or the word', async function () {
    const palette = (await import(path.join(PUBLIC, 'find_palette.js'))).default;
    const apps = {kind: 'board', text: 'apps', sub: 'apps.localhost:3000 · on laptop, Falkenstein', target: {kind: 'board', name: 'apps'}};
    const family = {kind: 'board', text: 'family', sub: 'family.localhost:4461 · not published yet', target: {kind: 'board', name: 'family'}};
    const shop = {kind: 'address', text: 'my-shop.localhost:3000', sub: 'goes to my_shop · board apps, on laptop, Falkenstein', target: {kind: 'board', name: 'apps'}};

    assert.deepStrictEqual(found(palette, 'apps.localhost:3000'), [apps]);
    assert.deepStrictEqual(found(palette, 'my-shop.localhost:3000'), [apps, shop]);
    assert.deepStrictEqual(found(palette, '4461'), [family]);
    assert.deepStrictEqual(found(palette, 'board').filter(v => v.kind === 'board'), [apps, family]);
    assert.deepStrictEqual(found(palette, 'vps1').filter(v => v.kind === 'board'), [apps]);
    assert.deepStrictEqual(found(palette, 'no such thing'), []);
});

// Two boards with the same app on them: a hit each, each of its own key, as Vue asks
test('the search: no two hits share a key', async function () {
    const palette = (await import(path.join(PUBLIC, 'find_palette.js'))).default;
    const boards = STATE.boards.concat([{name: 'notes-too', machines: ['vps1'], apps: ['notes'], port: 3000}]);
    const keys = palette.computed.items.call({state: Object.assign({}, STATE, {boards}), volumes: []}).map(v => v.key);
    assert.deepStrictEqual(keys.length, new Set(keys).size);
});

// What the search finds for `query`: each hit's kind, its words and what it opens
function found(palette, query)
{
    const self = {state: STATE, volumes: [], query};
    self.items = palette.computed.items.call(self);
    return palette.computed.matched.call(self).map(v => ({kind: v.kind, text: v.text, sub: v.sub, target: v.target}));
}
