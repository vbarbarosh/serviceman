const assert = require('assert');
const component_live = require('../../data_browser/tests/component_live');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const GB = 1024**3;
const TARGETS = [{value: 'laptop', label: 'Laptop'}, {value: 'vps1', label: 'VPS in Frankfurt'}];

// '../../data_table.js' is read at the page's root by a browser: here, from serviceman's page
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
globalThis.addEventListener = function () {};

test('copies that do not fit are one question, of what fits of them or nothing', async function () {
    const said = await page_read([asking('films'), asking('photos')]);
    assert.deepStrictEqual(said.cards, ['Copy 2 items to VPS in Frankfurt, media 5,210 files · 80.0GB Not enough space on VPS in Frankfurt Needed 80.0GB Free 41.0GB Fits 2,431 files, 40.6GB Copy what fits Cancel']);
    assert.strictEqual(said.panel, false, 'and the panel of the copies under way does not count them');
});

test('one that has room by now says so, one of which nothing fits has its button disabled, and a disk short of inodes says that', async function () {
    assert.deepStrictEqual((await page_read([asking('films', {bytes_free: 120*GB, fits: true})])).cards, ['Copy films to VPS in Frankfurt, media 5,210 files · 40.0GB Enough space on VPS in Frankfurt Needed 80.0GB Free 120GB Copy all Cancel']);
    assert.deepStrictEqual((await page_read([asking('films', {fit_files: 0, fit_bytes: 0})])).acts, ['Copy what fits -', 'Cancel']);
    assert.match((await page_read([asking('films', {bytes_free: 900*GB, inodes_free: 1200, fit_files: 1100})])).cards[0], /Needed 80\.0GB Free 900GB Inodes needed 5,210 Inodes free 1,200 Fits 1,100 files/);
});

test('its answer is for all that was asked for together', async function (t) {
    const {page, asked} = await page_live(t, [asking('films'), asking('photos')]);
    const [ask] = page.vm.copy_asks;
    await page.vm.copy_fit(ask);
    assert.deepStrictEqual(asked, ['POST /films/fit'], 'the queue knows what goes with it');
    await page.vm.copy_refuse(ask);
    assert.deepStrictEqual(asked.slice(1), ['POST /films/cancel', 'POST /photos/cancel']);
});

// "100% · 148 of 148 files" of a folder of 700 read as all of it
test('the line of a copy that brought what fits says how many did not', async function () {
    const films = Object.assign(asking('films'), {phase: 'ok', short: null, said: '552 files did not fit', files: 148, files_done: 148, size: 6*GB, received: 6*GB, ms: 9000, left: {links: 0, others: 0, unread: 0, room: 552, names: [{path: 'c.mkv', said: 'no room for it'}]}});
    const {html} = await page_read([films]);
    assert.match(words_of(html), /100% · 148 of 148 files · 6\.0GB of 6\.0GB · 552 skipped: no space/);
});

// A film of 20 GB dropped on a disk with 5 free went up until that was full
test('an upload of one file is held against the room as well', async function (t) {
    const {page, asked} = await page_live(t, [], {bytes_free: 5*GB, inodes_free: 1000});
    const answer = page.vm.room_check('/srv', [{file: {name: 'film.mkv', size: 20*GB}, dir: ''}], []);
    await new Promise(v => setTimeout(v, 5));
    assert.deepStrictEqual([page.vm.room_ask.files, page.vm.room_ask.fit_files], [1, 0]);
    assert.deepStrictEqual(page.vm.room_ask.facts.map(v => `${v.name} ${v.said}`), ['Needed 20.0GB', 'Free 5.0GB']);
    page.vm.room_answer(false);
    assert.strictEqual(await answer, null);
    const took = await page.vm.room_check('/srv', [{file: {name: 'a.txt', size: 7}, dir: ''}], []);
    assert.deepStrictEqual([took.files.length, asked.length], [1, 0]);
});

// A copy that asks, of two files' worth of folder: 41 GB free, 80 needed with all asked for with it
function asking(name, short)
{
    return {id: name, batch: 'b1', from: {disk: 'laptop', path: `/home/user/${name}`}, to: {disk: 'vps1', dir: '/srv/media'}, name, kind: 'dir', size: 40*GB, files: 2605, files_done: 0, left: {links: 0, others: 0, unread: 0, room: 0, names: []}, received: 0, began_at: null, ms: 0, samples: [], now: null, phase: 'asks', said: 'Not enough space on vps1', wait_s: 0, path: null, short: Object.assign({bytes_free: 41*GB, inodes_free: 4000000, bytes: 80*GB, files: 5210, fit_bytes: 40.6*GB, fit_files: 2431, fits: false, looked_ms: 0}, short)};
}

// The laptop's Files as a person reads them: {cards, acts, panel, html}, the questions as their
// words, their buttons, a disabled one with a dash after it, and whether the panel of the copies is
// there
async function page_read(items)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const page = Object.assign({}, file_manager, {
        data: function () {
            return Object.assign(file_manager.data.call(this), {transfer_items: items});
        },
    });
    const html = await renderToString(createSSRApp(page, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'laptop', targets: TARGETS}));
    const cards = Array.from(html.matchAll(/<div class="card fm-uploads fm-room">(.*?)<\/div><\/div>/gs), v => v[1]);
    return {
        cards: cards.map(words_of),
        acts: cards.flatMap(v => Array.from(v.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs), vv => `${words_of(vv[2])}${/ disabled/.test(vv[1]) ? ' -' : ''}`)),
        html,
        panel: /fm-copy-summary/.test(cards.reduce((text, v) => text.replace(v, ''), html)),
    };
}

// The page alive, its copies these, and what it asked of them; room, what the disk shown answers
async function page_live(t, items, room)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        if (address.startsWith('/fs/room')) {
            return {ok: true, json: async () => room};
        }
        if ((options !== undefined) && (options.method === 'POST')) {
            asked.push(`POST ${address.slice('/api/v1/transfers'.length)}`);
            return {ok: true, json: async () => ({})};
        }
        return {ok: true, json: async () => ({items, paused: false, path: '/srv'})};
    });
    const page = component_live(Object.assign({}, file_manager, {mounted: undefined, beforeUnmount: undefined, unmounted: undefined}), {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'laptop', targets: TARGETS});
    page.vm.transfer_items = items;
    t.after(function () {
        clearTimeout(page.vm.transfers_timer);
        page.close();
    });
    return {page, asked};
}

function words_of(html)
{
    return html.replace(/<[^>]*>/g, ' ').replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim();
}
