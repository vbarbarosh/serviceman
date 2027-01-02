const assert = require('assert');
const component_drive = require('../../../tests/component_drive');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

// The component imports the host's table from its own base, '../../data_table.js', which a
// browser reads at the page's root: here, from serviceman's page
const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = url.pathToFileURL(path.join(__dirname, '..', 'ui')).href;
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(UI)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        return next(specifier, context);
    },
});
// Its uploads ask the window before it closes, from the moment they are loaded
globalThis.addEventListener = function () {};

const PLAN = {path: 'trip/plan.md', kind: 'file', size: 35, mtime_ms: Date.UTC(2026, 11, 24), from: {size: 17, mtime_ms: Date.UTC(2026, 11, 20)}, standing: 'newer'};
const NOTES = {path: 'notes.txt', kind: 'file', size: 11, mtime_ms: Date.UTC(2026, 11, 20), from: {size: 11, mtime_ms: Date.UTC(2026, 11, 20)}, standing: 'same'};
const TWO_THERE = {files: 6, there: 2, newer: 1, same: 1, taken: ['notes.txt'], names: [PLAN, NOTES]};

test('a copy asks before it writes over what is there, and nothing goes until it is answered', async function (t) {
    const {page, asked} = await page_open(t, {there: TWO_THERE});
    const done = copy_press(page, ['notes.txt', 'trip']);
    await settled();
    assert.deepStrictEqual([page.there_ask.title, page.there_words.text], ['Copy 2 items to Server', '2 of 6 files exist, 1 newer']);
    assert.deepStrictEqual(asked, [{ask: '/there', from: {disk: 'laptop', dir: '/home/user', names: ['notes.txt', 'trip']}, to: {disk: 'server', dir: '/srv'}}]);
    page.there_answer('');
    await done;
    assert.strictEqual(asked.length, 1, 'and none is asked for');
    assert.deepStrictEqual([page.there_ask, page.mode, page.chosen_names, page.acting], [null, 'copy', ['notes.txt', 'trip'], false], 'the names stay ticked, for another folder');
});

test('the rest is copied without the names that are there themselves, and all of them when they are written over', async function (t) {
    const {page, asked} = await page_open(t, {there: TWO_THERE});
    const kept = copy_press(page, ['notes.txt', 'trip']);
    await settled();
    page.there_answer('keep');
    await kept;
    assert.deepStrictEqual(asked.slice(1).map(v => [v.ask, v.from.dir, v.from.names, v.to.dir, v.there]), [['', '/home/user', ['trip'], '/srv', 'keep']]);
    assert.deepStrictEqual([page.mode, page.chosen_names], ['', []]);

    const over = copy_press(page, ['notes.txt', 'trip']);
    await settled();
    page.there_answer('over');
    await over;
    assert.deepStrictEqual(asked.slice(3).map(v => [v.ask, v.from.dir, v.from.names, v.to.dir, v.there]), [['', '/home/user', ['notes.txt', 'trip'], '/srv', 'over']], 'asked for at once, so that they are weighed together');
});

test('with nothing of it there the copy goes with no question, and a remote that cannot be asked says why', async function (t) {
    const free = await page_open(t, {there: {files: null, there: 0, newer: 0, same: 0, taken: [], names: []}});
    await copy_press(free.page, ['trip']);
    assert.deepStrictEqual(free.asked.map(v => v.ask), ['/there', '']);

    const away = await page_open(t, {there: null});
    await copy_press(away.page, ['trip']);
    assert.deepStrictEqual(away.asked.map(v => v.ask), ['/there'], 'nothing goes unasked');
    assert.deepStrictEqual([away.page.act_note, away.page.act_bad, away.page.mode, away.page.acting], ['server is offline', true, 'copy', false]);
});

// The question opens on the folder shown, on the remote shown
test('the folder the names stand in is no place to copy them to', async function (t) {
    const {page, asked} = await page_open(t, {there: TWO_THERE});
    for (const dir of ['/home/user', '/home/user/']) {
        await copy_press(page, ['trip'], {disk: 'laptop', dir});
    }
    assert.deepStrictEqual([page.copy_here, asked], [true, []]);
    const done = copy_press(page, ['trip'], {disk: 'laptop', dir: '/home/user/trips'});
    await settled();
    assert.deepStrictEqual([page.copy_here, asked.length], [false, 1], 'another folder of the same remote is one');
    page.there_answer('');
    await done;
});

test('an upload asks the same, one drop after the other, and brings only what is not there', async function (t) {
    const folders = {
        '?path=%2Fhome%2Fuser': {path: '/home/user', items: [{name: 'trip', kind: 'dir'}, {name: 'notes.txt', kind: 'file', size: 11, mtime_ms: Date.UTC(2026, 11, 20)}]},
        '?tree=1&path=%2Fhome%2Fuser%2Ftrip': [{type: 'file', path: 'plan.md', size: 35, mtime_ms: Date.UTC(2026, 11, 24)}],
    };
    const {page} = await page_open(t, {folders});
    const went = [];
    page.queue.take = function (list) {
        went.push(list.map(v => v.label));
    };
    page.room_check = async function (dir, files, dirs) {
        return {files, dirs};
    };
    const trip = [upload('trip', 'plan.md', 17), upload('trip', 'photo.jpg', 7), upload('', 'notes.txt', 11)];
    const first = page.take(trip, []);
    await settled();
    const second = page.take([upload('', 'notes.txt', 40)], []);
    await settled();
    assert.strictEqual(page.there_asks.length, 2);
    assert.deepStrictEqual([page.there_ask.title, page.there_words.text, page.there_words.rest], ['Upload to user', '2 of 3 files exist, 1 newer', 'Skip existing']);
    page.there_answer('keep');
    await first;
    assert.deepStrictEqual(went, [['trip/photo.jpg']]);
    assert.strictEqual(page.there_words.text, 'notes.txt exists', 'the second drop is asked about next');
    page.there_answer('over');
    await second;
    assert.deepStrictEqual(went.slice(1), [['notes.txt']]);
    await page.take([upload('', 'new.txt', 1)], []);
    assert.deepStrictEqual([went.slice(2), page.there_ask], [[['new.txt']], null], 'nothing to ask of a new one');
});

test('the question stands in the bar with the files under it, each as it is there and as it comes', async function (t) {
    // In the year of the files: a date of any other year is drawn with it
    t.mock.timers.enable({apis: ['Date'], now: Date.UTC(2026, 11, 28)});
    const drawn = await bar_draw({there_asks: [Object.assign({}, TWO_THERE, {id: 1, title: 'Copy 2 items to Server', files: 1300, there: 1282})]});
    assert.ok(drawn.text.includes('Copy 2 items to Server — '), drawn.text);
    assert.deepStrictEqual(drawn.acts, ['Skip existing', 'Overwrite', 'Cancel']);
    assert.ok(/trip\/plan\.md Existing 35B · 24 Dec \d\d:\d\d newer New 17B · 20 Dec \d\d:\d\d/.test(drawn.text), drawn.text);
    assert.ok(/notes\.txt Existing 11B · 20 Dec \d\d:\d\d New 11B · 20 Dec \d\d:\d\d/.test(drawn.text), 'the older one is not called newer');
    assert.ok(drawn.text.includes(' 2 of 1,282 '));
    assert.deepStrictEqual((await bar_draw({})).acts, [], 'with nothing asked the bar is as it was');
});

// Rename went with the second file ticked, and a long name pushed every button to the next row
test('the buttons for what is ticked are the same for one and for many, after the name', async function () {
    const items = ['notes.txt', 'plan.md'].map(v => ({name: v, kind: 'file', size: null, mtime_ms: 1}));
    const one = await bar_draw({items, chosen: {'notes.txt': true}});
    const two = await bar_draw({items, chosen: {'notes.txt': true, 'plan.md': true}});
    assert.match(one.html, /<b class="fm-chosen" title="notes\.txt">notes\.txt<\/b>/);
    assert.match(two.html, /<b class="fm-chosen" title="2 items">2 items<\/b>/);
    assert.ok(one.text.includes(' notes.txt Download Rename Move… Delete… '), one.text);
    assert.ok(two.text.includes(' 2 items Download Rename Move… Delete… '), two.text);
    assert.deepStrictEqual([one, two].map(v => /<button type="button"([^>]*)>Rename</.exec(v.html)[1]), ['', ' disabled title="One at a time"']);
});

// One file was asked about in a folder's words: "Delete notes.txt? A folder goes with everything
// in it, and nothing brings it back."
test('Delete says what goes with what is ticked: a folder takes all it holds', async function () {
    const file_manager = (await import('../ui/file_manager.js')).default;
    const page = component_drive(file_manager, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'laptop', targets: []});
    page.items = [['photos', 'dir'], ['music', 'dir'], ['notes.txt', 'file'], ['plan.md', 'file'], ['latest', 'link']].map(v => ({name: v[0], kind: v[1], size: null, mtime_ms: 1}));
    const asked = {
        'notes.txt': ['notes.txt', 'Cannot be undone'],
        latest: ['latest', 'Cannot be undone'],
        photos: ['photos', 'Everything inside is deleted. Cannot be undone'],
        'notes.txt plan.md': ['2 items', 'Cannot be undone'],
        'photos notes.txt': ['2 items', 'Everything inside is deleted. Cannot be undone'],
        'photos music': ['2 items', 'Everything inside is deleted. Cannot be undone'],
    };
    for (const [names, said] of Object.entries(asked)) {
        page.chosen = Object.fromEntries(names.split(' ').map(v => [v, true]));
        assert.deepStrictEqual([page.chosen_text, page.delete_says], said, names);
    }
});

// A desktop app puts what is deleted on its computer in the trash there. The same page then shows a
// folder of a remote, where nothing brings it back
test('Delete says where what is ticked goes, while the host names a place', async function () {
    const file_manager = (await import('../ui/file_manager.js')).default;
    const page = component_drive(file_manager, {base: '/fs', start: '', offline: false, deletes_to: 'the trash of this computer'});
    page.items = [['photos', 'dir'], ['music', 'dir'], ['notes.txt', 'file'], ['plan.md', 'file'], ['latest', 'link']].map(v => ({name: v[0], kind: v[1], size: null, mtime_ms: 1}));
    const asked = {
        'notes.txt': 'Moves to the trash of this computer',
        latest: 'Moves to the trash of this computer',
        photos: 'Moves to the trash of this computer',
        'notes.txt plan.md': 'Moves to the trash of this computer',
        'photos notes.txt': 'Moves to the trash of this computer',
        'photos music': 'Moves to the trash of this computer',
    };
    for (const [names, said] of Object.entries(asked)) {
        page.chosen = Object.fromEntries(names.split(' ').map(v => [v, true]));
        assert.strictEqual(page.delete_says, said, names);
    }
    for (const none of ['', null, undefined]) {
        page.deletes_to = none;
        assert.strictEqual(page.delete_says, 'Everything inside is deleted. Cannot be undone');
    }

    const ticked = {mode: 'delete', items: page.items, chosen: {'notes.txt': true}};
    const here = await bar_draw(ticked, {title: 'Laptop', deletes_to: 'the trash of this computer'});
    assert.ok(here.text.includes('Delete notes.txt? Moves to the trash of this computer Delete Cancel'), here.text);
    const there = await bar_draw(ticked, {title: 'Server'});
    assert.ok(there.text.includes('Delete notes.txt? Cannot be undone Delete Cancel'), there.text);
});

// The list of the laptop's /home/user, and what it asked of the copies: {page, asked}
//
//     there      the answer to what is there already; null for a remote that cannot be reached
//     folders    the answers of the folder read before an upload, by their queries
async function page_open(t, {there, folders})
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        if (address.startsWith('/fs')) {
            return answer_of(folders[address.slice('/fs'.length)]);
        }
        if ((options === undefined) || (options.method !== 'POST')) {
            return answer_of({items: [], paused: false});
        }
        const ask = address.slice('/api/v1/transfers'.length);
        asked.push(Object.assign({ask}, JSON.parse(options.body)));
        if (ask !== '/there') {
            return answer_of({id: 'c0ffee'});
        }
        return (there === null) ? {ok: false, status: 502, json: async () => ({error: 'server is offline'})} : answer_of(there);
    });
    const page = component_drive(file_manager, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'laptop', targets: [{value: 'laptop', label: 'Laptop (this remote)'}, {value: 'server', label: 'Server'}]});
    page.path = '/home/user';
    page.$nextTick = function () {};
    return {page, asked};
}

function answer_of(value)
{
    return {ok: true, status: 200, json: async () => value};
}

// The names ticked, the remote and the folder picked, and Copy pressed
function copy_press(page, names, to = {disk: 'server', dir: '/srv'})
{
    page.chosen = Object.fromEntries(names.map(v => [v, true]));
    Object.assign(page, {items: names.map(v => ({name: v, kind: 'file'})), mode: 'copy', copy_disk: to.disk, copy_dir: to.dir});
    return page.copy_start();
}

function upload(dir, name, size)
{
    return {file: {name, size, lastModified: Date.UTC(2026, 11, 20)}, dir};
}

async function settled()
{
    for (let i = 0; i < 20; ++i) {
        await new Promise(v => setImmediate(v));
    }
}

// The page as it is drawn: its words in a line, and the answers in its bar
async function bar_draw(data, props = {})
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const page = Object.assign({}, file_manager, {
        data: function () {
            return Object.assign(file_manager.data.call(this), {path: '/home/user'}, data);
        },
    });
    const html = await renderToString(createSSRApp(page, Object.assign({base: '/fs', start: '', offline: false}, props)));
    return {
        html,
        text: words_of(html),
        acts: Array.from(html.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)).map(v => words_of(v[1])).filter(v => /^(Skip existing|Overwrite|Cancel)$/.test(v)),
    };
}

function words_of(html)
{
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
