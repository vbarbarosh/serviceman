const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const VPS1 = {name: 'vps1', title: 'Hetzner, Falkenstein', token: '0123456789abcdef0123456789abcdef', logs: 'all', log_dirs: [{path: '/var/log/nginx/*.log', service: 'nginx'}], inbound: {ssh: true}};

// What names a machine, and so keeps its name and keeps it from being removed: a service on it,
// alone or among others, a forward or a mount at either end, a board, a load test; a service
// asking for a tag, or on another machine, does not
test('what in the config names a machine: services, forwards, mounts, boards, load tests', async function () {
    const remote_named_by = (await import(path.join(PUBLIC, 'remote_named_by.js'))).default;
    const json = {
        services: [
            {name: 'authwall', remote: 'vps1'},
            {name: 'notes', remotes: ['vps2', 'vps1']},
            {name: 'shop', remotes: 'vps1'},
            {name: 'gpu-job', remotes: ['#gpu']},
            {name: 'far', remote: 'vps2'},
        ],
        forwards: [{label: 'mongodb-1 → vps1', from: {remote: 'vps2', port: 27017}, to: {remote: 'vps1', port: 27018}}, {from: {remote: 'vps2'}, to: {remote: 'laptop'}}],
        mounts: [{label: 'photos', from: {remote: 'vps1', path: '/srv'}, to: {remote: 'laptop', path: '/mnt'}}],
        boards: [{name: 'ops', machines: ['vps1', 'vps2']}, {name: 'home', machines: 'laptop'}],
        load_tests: [{name: 'shop-500', remote: 'vps1', service: 'shop'}],
    };
    assert.deepStrictEqual(remote_named_by(json, 'vps1'), [
        {kind: 'service', name: 'authwall'},
        {kind: 'service', name: 'notes'},
        {kind: 'service', name: 'shop'},
        {kind: 'forward', name: 'mongodb-1 → vps1'},
        {kind: 'mount', name: 'photos'},
        {kind: 'board', name: 'ops'},
        {kind: 'load test', name: 'shop-500'},
    ]);
    assert.deepStrictEqual(remote_named_by({}, 'vps1'), []);
    assert.deepStrictEqual(remote_named_by({services: [{name: 'x', remote: 'vps1'}]}, 'vps9'), []);
});

// A machine's Settings is a card a setting, each saved alone: Title writes the entry with its
// title alone changed, its logs, log folders and door kept; Drawn as writes its kind alone; a new
// token is said before it is saved; a name the services still use is not saved at all, and says
// why; Cancel puts the card back as it was
test('a machine\'s Settings: each card says its change and what Save does, and saves it alone', async function () {
    const form = await form_of();

    const title = form_self(form, VPS1, []);
    title.card_open('title');
    assert.deepStrictEqual([title.changes, title.save_ok, title.foot.text], [[], false, '']);
    title.model.title = 'Hetzner, Falkenstein, rack 2';
    assert.deepStrictEqual(title.changes, ['Hetzner, Falkenstein → Hetzner, Falkenstein, rack 2']);
    assert.deepStrictEqual([title.save_ok, title.foot], [true, {text: 'Only how the pages name it: nothing restarts.', bad: false}]);
    const written = await saved(() => title.card_save());
    assert.deepStrictEqual(written, [{url: '/api/v1/remotes/vps1', method: 'PUT', body: {remote: Object.assign({}, VPS1, {title: 'Hetzner, Falkenstein, rack 2'})}}]);

    const kind = form_self(form, VPS1, []);
    kind.kind = 'server';
    kind.card_open('kind');
    kind.kind_pick = 'laptop';
    assert.deepStrictEqual([kind.changes, kind.foot.text], [['a server → a laptop'], 'Only how the pages draw it: nothing restarts.']);
    assert.deepStrictEqual(await saved(() => kind.card_save()), [{url: '/api/v1/remotes/vps1/kind', method: 'PUT', body: {kind: 'laptop'}}]);
    assert.deepStrictEqual([kind.kind, kind.open], ['laptop', '']);

    const access = form_self(form, VPS1, []);
    access.access_another();
    assert.deepStrictEqual([access.open, access.changes, access.save_ok], ['access', ['a new token'], true]);
    assert.match(access.model.token, /^[0-9a-f]{64}$/);
    assert.strictEqual(access.foot.text, 'Its agent keeps the old token: once this is saved, vps1 cannot dial in until it is given the new one, with the line its Install tab has.');
    access.card_cancel();
    assert.deepStrictEqual([access.open, access.model.token], ['', VPS1.token]);

    const named = form_self(form, VPS1, [{kind: 'service', name: 'authwall'}, {kind: 'service', name: 'uptime-kuma'}]);
    named.card_open('name');
    named.model.name = 'vps-new';
    assert.deepStrictEqual([named.changes, named.save_ok, named.foot], [['vps1 → vps-new'], false, {text: 'Not while authwall and uptime-kuma run on it: a new name waits until they move.', bad: true}]);
    assert.deepStrictEqual(await saved(() => named.card_save()), []);
    named.model.name = 'Bad Name';
    assert.deepStrictEqual(named.foot, {text: 'Lowercase letters, digits, - and _ only, starting with a letter or a digit.', bad: true});

    const free = form_self(form, VPS1, []);
    free.card_open('name');
    free.model.name = 'vps-new';
    assert.deepStrictEqual([free.save_ok, free.foot.text], [true, 'Renames it here; its agent dials in again as vps-new. Nothing restarts.']);
    assert.deepStrictEqual(await saved(() => free.card_save()), [{url: '/api/v1/remotes/vps1', method: 'PUT', body: {remote: Object.assign({}, VPS1, {name: 'vps-new'})}}]);
});

// Boards, on a machine's Settings: a tick for each board there is. Save writes the machine onto the
// ones just ticked and off the ones just unticked, in the list as the config has it by then: the
// rest of a board, and a board made meanwhile, stay as they are. A refusal is said on the card,
// which stays open
test('a machine\'s Settings: Boards ticks the ones it opens, and writes those alone', async function () {
    const form = await form_of();
    const boards = [{name: 'apps', machines: ['laptop'], apps: ['notes']}, {name: 'home', machines: ['laptop', 'vps1'], apps: [], port: 4461}, {name: 'work', apps: ['shop']}];
    const made_since = {name: 'games', machines: ['vps1'], apps: []};

    const card = form_self(form, VPS1, [], boards);
    assert.deepStrictEqual(boards_card(card), {value: 'home', says: 'your apps on one page; a browser on vps1 opens home.localhost:4461'});
    card.card_open('boards');
    assert.deepStrictEqual([card.boards_pick, card.changes, card.save_ok], [['home'], [], false]);
    card.boards_pick = ['home', 'apps'];
    assert.deepStrictEqual([card.changes, card.save_ok], [['home → apps, home'], true]);
    assert.deepStrictEqual(card.foot, {text: 'On vps1 alone: nobody else on its network reaches them. Nothing restarts.', bad: false});
    const apps_on = {name: 'apps', machines: ['laptop', 'vps1'], apps: ['notes']};
    assert.deepStrictEqual(await saved(() => card.card_save(), boards.concat([made_since])), [{url: '/api/v1/boards', method: 'PUT', body: {boards: [apps_on, boards[1], boards[2], made_since]}}]);

    card.boards_pick = [];
    assert.deepStrictEqual(card.changes, ['home → none']);
    const home_off = {name: 'home', machines: ['laptop'], apps: [], port: 4461};
    assert.deepStrictEqual(await saved(() => card.card_save(), boards), [{url: '/api/v1/boards', method: 'PUT', body: {boards: [boards[0], home_off, boards[2]]}}]);

    card.boards_pick = ['work'];
    await refused('boards[2]: work.localhost is a board and an app on vps1', () => card.card_save());
    assert.deepStrictEqual([card.open, card.busy, card.foot], ['boards', false, {text: 'boards[2]: work.localhost is a board and an app on vps1', bad: true}]);

    assert.deepStrictEqual(boards_card(form_self(form, VPS1, [], [boards[0]])), {value: 'none', says: 'your apps on one page; once published here, a browser on vps1 opens apps.localhost:3000'});
    assert.deepStrictEqual(boards_card(form_self(form, VPS1, [], [])), {value: 'none', says: 'your apps on one page, which a browser on vps1 opens at localhost'});
});

// What the Boards card says at rest
function boards_card(self)
{
    const {value, says} = self.cards.find(v => v.id === 'boards');
    return {value, says};
}

// The form's own code, its imports the ones these cards use
async function form_of()
{
    const text = fs.readFileSync(path.join(PUBLIC, 'remote_form.js'), 'utf8');
    const kept = ['./board_host.js', './control_call.js', './entry_from_form.js'];
    const names = [];
    const values = [];
    for (const [, name, from] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(name);
        values.push(kept.includes(from) ? (await import(path.join(PUBLIC, from))).default : undefined);
    }
    const body = text.replace(/^import .*$/gm, '').replace(/^export default (\w+);$/m, 'return $1;');
    return new Function(...names, `'use strict';\n${body}`)(...values);
}

// The form for `original` as its page gives it, its computed parts read as Vue reads them;
// $emit, $nextTick and $el do nothing here
function form_self(form, original, named_by, boards = [])
{
    const props = {original, control: null, tailnet: null, named_by, boards};
    const self = Object.assign({}, form.methods, form.data.call(props), props, {$emit: function () {}, $nextTick: function () {}});
    for (const [key, computed] of Object.entries(form.computed)) {
        Object.defineProperty(self, key, {get: () => computed.call(self)});
    }
    form.created.call(self);
    return self;
}

// What `run` asks serviceman to write: each request's address, method and body, answered with a
// yes; what it reads is the app boards, `boards`
async function saved(run, boards)
{
    const before = global.fetch;
    const out = [];
    global.fetch = async function (url, options) {
        if (options.method === 'GET') {
            return {ok: true, json: () => Promise.resolve({boards: structuredClone(boards)})};
        }
        out.push({url, method: options.method, body: JSON.parse(options.body)});
        return {ok: true, json: () => Promise.resolve({})};
    };
    try {
        await run();
    }
    finally {
        global.fetch = before;
    }
    return out;
}

// `run` with serviceman refusing what it is asked, in `words`
async function refused(words, run)
{
    const before = global.fetch;
    global.fetch = async function () {
        return {ok: false, json: () => Promise.resolve({error: words})};
    };
    try {
        await run();
    }
    finally {
        global.fetch = before;
    }
}
