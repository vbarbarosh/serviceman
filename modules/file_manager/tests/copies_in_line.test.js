const assert = require('assert');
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

const GB = 1024**3;

// Said "Copy to Laptop, backups · 39% · 812 of 1690 files" of the two: that there were two, and
// which, stood nowhere
test('two folders asked for one after the other are two rows, each with how it stands', async function () {
    const said = await panel_read([copy_going('photos'), copy_of('recordings')]);
    assert.strictEqual(said.title, '2 copies to Laptop, backups');
    assert.deepStrictEqual(said.rows, ['photos 65% 31.2GB of 48.0GB', 'recordings waits its turn 32.0GB']);
    assert.deepStrictEqual(said.crosses, ['Cancel photos', 'Cancel recordings']);
    assert.ok(said.acts.includes('Cancel all'), 'its button stops both');
});

test('a folder still being counted has its row at once', async function () {
    const said = await panel_read([copy_going('photos'), copy_of('recordings', {kind: null, size: null, files: null})]);
    assert.deepStrictEqual(said.rows, ['photos 65% 31.2GB of 48.0GB', 'recordings being counted…']);
});

test('one copy alone is the panel itself, by its name, with no row', async function () {
    const said = await panel_read([copy_going('photos')]);
    assert.deepStrictEqual([said.title, said.rows], ['Copy photos to Laptop, backups', []]);
    assert.ok(said.acts.includes('Cancel') && (said.acts.includes('Cancel all') === false));
});

test('a row says where its copy goes when they go to several places', async function () {
    const said = await panel_read([copy_going('photos'), copy_of('recordings', {to: {disk: 'desktop', dir: '/srv/media'}})]);
    assert.strictEqual(said.title, '2 copies');
    assert.deepStrictEqual(said.rows, ['photos to Laptop, backups 65% 31.2GB of 48.0GB', 'recordings to Desktop, media waits its turn 32.0GB']);
});

test('a copy that failed says why in its row, once, and one that is over says done', async function () {
    const said = await panel_read([
        copy_of('photos', {phase: 'ok', files_done: 410, received: 32*GB, ms: 1000}),
        copy_of('old.iso', {kind: 'file', files: null, size: 4*GB, phase: 'error', said: 'ENOSPC: no space left on device, write', ms: 1000}),
        copy_going('recordings', {phase: 'retrying', said: 'laptop cannot be reached', wait_s: 12}),
    ]);
    assert.deepStrictEqual(said.rows, ['photos done 32.0GB', 'old.iso ENOSPC: no space left on device, write 4.0GB', 'recordings trying again in 12s 31.2GB of 48.0GB']);
    assert.deepStrictEqual(said.crosses, ['Cancel recordings'], 'what is over is not given up');
    assert.strictEqual(said.text.split('ENOSPC').length - 1, 2, 'in the row and its title, and nowhere else');
});

test('a long line shows what failed, the copy under way and the ones after it, and all when asked', async function () {
    const items = Array.from({length: 9}, (_, i) => copy_of(`done-${i}`, {phase: 'ok', received: 32*GB, ms: 1000}));
    items[4] = copy_of('failed', {phase: 'error', said: 'EACCES: permission denied', ms: 1000});
    items.push(copy_going('now'), ...Array.from({length: 9}, (_, i) => copy_of(`next-${i}`)));
    const said = await panel_read(items);
    assert.deepStrictEqual(said.rows.map(v => v.split(' ')[0]), ['failed', 'now', 'next-0', 'next-1', 'next-2', 'next-3']);
    assert.ok(said.acts.includes('Show all 19'));
    const all = await panel_read(items, {transfers_whole: true});
    assert.deepStrictEqual([all.rows.length, all.acts.includes('Show fewer')], [19, true]);
});

test('a copy taken off the line before it began leaves nothing behind, the other counted alone', async function () {
    const said = await panel_read([copy_going('photos'), copy_of('recordings', {phase: 'cancelled'})]);
    assert.deepStrictEqual([said.title, said.rows], ['Copy photos to Laptop, backups', []]);
    assert.ok(said.text.includes('65% · 812 of 1280 files · 31.2GB of 48.0GB'));
});

// The folder stopped at 31 GB kept its 48 in the count, so the other one, whole, ended at 80%
test('a copy stopped among others counts for what it carried, and the rest end at 100%', async function () {
    const stopped = copy_going('photos', {phase: 'cancelled', said: '812 of 1280 files landed'});
    const said = await panel_read([stopped, copy_of('recordings', {phase: 'ok', files_done: 410, received: 32*GB, ms: 1000})]);
    assert.ok(said.text.includes('100% · 1222 of 1222 files · 63.2GB of 63.2GB'));
    assert.deepStrictEqual(said.rows, ['photos stopped · 812 of 1280 files landed 31.2GB of 48.0GB', 'recordings done 32.0GB']);
    const alone = await panel_read([stopped]);
    assert.ok(alone.text.includes('65% · 812 of 1280 files · 31.2GB of 48.0GB · stopped'), 'alone it says how far it came of the whole');
});

test('the × of a row gives up that copy alone, and its row says so at once', async function (t) {
    const file_manager = (await import('../ui/file_manager.js')).default;
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        asked.push(`${((options === undefined) || (options.method === undefined)) ? 'GET' : options.method} ${address}`);
        return {ok: true, status: 200, json: async () => ({items: [], paused: false})};
    });
    const item = copy_of('recordings');
    const read = [];
    const done = file_manager.methods.transfer_cancel.call({transfers: '/api/v1/transfers', transfers_read: () => read.push(asked.length)}, item);
    assert.strictEqual(item.phase, 'cancelled', 'before the host has answered');
    await done;
    assert.deepStrictEqual([asked, read], [[`POST /api/v1/transfers/${item.id}/cancel`], [1]]);
});

// Its panel was 6000 px above, and nothing in view said the copy had begun
test('a copy asked for deep in a long folder is said where the person is, until its panel is seen', async function (t) {
    const said = await panel_read([copy_going('photos'), copy_of('recordings')], {copies_away: true});
    assert.strictEqual(said.line, '2 copies to Laptop, backups 39% · 812 of 1690 files · 31.2GB of 80.0GB Show them');
    assert.strictEqual((await panel_read([], {copies_away: true})).line, null, 'nothing is said of copies taken off the page');

    const {copies_look, copies_seen} = (await import('../ui/file_manager.js')).default.methods;
    const watched = [];
    globalThis.IntersectionObserver = function (told) {
        return {observe: v => watched.push({element: v, told}), disconnect: () => watched.pop()};
    };
    t.after(() => delete globalThis.IntersectionObserver);
    const panel = {parentElement: null, bottom: 600, getBoundingClientRect: () => ({bottom: panel.bottom})};
    const page = {$refs: {copies: {$el: panel}}, copies_away: false, copies_seen};
    copies_look.call(page);
    assert.deepStrictEqual([page.copies_away, watched.length], [false, 0], 'a panel in view speaks for itself');

    panel.bottom = -6000;
    copies_look.call(page);
    assert.deepStrictEqual([page.copies_away, watched.length], [true, 1]);
    watched[0].told([{isIntersecting: false}]);
    assert.strictEqual(page.copies_away, true);
    watched[0].told([{isIntersecting: true}]);
    assert.deepStrictEqual([page.copies_away, watched.length], [false, 0]);
});

// A folder of 32 GB in line, as the host lists it
function copy_of(name, over)
{
    return Object.assign({id: Buffer.from(name).toString('hex'), from: {disk: 'server', path: `/srv/${name}`}, to: {disk: 'laptop', dir: '/home/user/backups'}, name, kind: 'dir', size: 32*GB, files: 410, files_done: 0, left: {links: 0, others: 0, unread: 0, names: []}, received: 0, began_at: null, ms: 0, samples: [], now: null, phase: 'waiting', said: '', wait_s: 0, path: null}, over);
}

// A folder under way, 31.2 of its 48 GB in
function copy_going(name, over)
{
    return copy_of(name, Object.assign({size: 48*GB, files: 1280, files_done: 812, received: 31.2*GB, began_at: 0, ms: 341000, phase: 'copying', now: {label: `${name}/a.mov`, size: 2*GB, done: GB}}, over));
}

// The panel of the copies as a person reads it on the machine they come from: {title, rows, acts,
// crosses, line, text}, a row as its words in a line, its × by the name it is read out by, the line
// that speaks for a panel out of view, null for none
async function panel_read(items, data)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const page = Object.assign({}, file_manager, {
        data: function () {
            return Object.assign(file_manager.data.call(this), {transfer_items: items}, data);
        },
    });
    const targets = [{value: 'server', label: 'Server'}, {value: 'laptop', label: 'Laptop'}, {value: 'desktop', label: 'Desktop'}];
    const text = await renderToString(createSSRApp(page, {base: '/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'server', targets}));
    const title = /<div class="list-head"><b>(.*?)<\/b>/.exec(text);
    const line = /<p class="fm-said">(.*?)<\/p>/.exec(text);
    return {
        title: (title === null) ? null : words_of(title[1]),
        rows: Array.from(text.matchAll(/<li\b.*?<\/li>/gs)).map(v => words_of(v[0])),
        acts: Array.from(text.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)).map(v => words_of(v[1])).filter(v => (v !== '')),
        crosses: Array.from(text.matchAll(/aria-label="(Cancel [^"]*)"/g)).map(v => v[1]),
        line: (line === null) ? null : words_of(line[1]),
        text,
    };
}

function words_of(html)
{
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
