const assert = require('assert');
const component_drive = require('../../../tests/component_drive');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

// The component imports the host's files from its own base, '../../folder_field.js', which a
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

const LAPTOP = {value: 'laptop', label: 'Laptop (this machine)', title: 'Laptop', base: '/laptop/fs', online: true};
const SERVER = {value: 'server', label: 'Home server', title: 'Home server', base: '/server/fs', online: true};
const VPS = {value: 'vps1', label: 'VPS (offline)', title: 'VPS', base: '/vps1/fs', online: false};

test('the folder is asked for on the machine picked, and one that is not there is said', async function (t) {
    const {page, asked} = await page_open(t);
    page.mode_open('copy');
    assert.deepStrictEqual([page.copy_target.base, page.copy_dir], ['/laptop/fs', '/home/user'], 'this machine and this folder first');
    page.copy_disk = 'server';
    assert.strictEqual(page.copy_target.base, '/server/fs');
    page.copy_dir = '/srv/new';
    assert.strictEqual(page.note_shown, '', 'nothing before the field has found what is there');
    page.ask_found = {path: '/srv/new', is: 'none', why: ''};
    assert.deepStrictEqual([page.note_shown, page.note_bad, page.ask_refusal], ['There is no /srv/new on Home server: the copy makes it.', false, '']);
    await page.copy_start();
    assert.deepStrictEqual(asked.map(v => v.to), [{disk: 'server', dir: '/srv/new'}, {disk: 'server', dir: '/srv/new'}], 'what is there, then the copy');
});

test('nothing goes to a file, nor a move to a folder that is not there', async function (t) {
    const {page, asked} = await page_open(t);
    page.mode_open('copy');
    Object.assign(page, {copy_disk: 'server', copy_dir: '/srv/notes.txt', ask_found: {path: '/srv/notes.txt', is: 'file', why: ''}});
    assert.strictEqual(page.ask_refusal, '/srv/notes.txt on Home server is a file: pick a folder.');
    await page.copy_start();
    page.mode_open('move');
    assert.strictEqual(page.ask_refusal, '', 'another question, nothing found yet');
    Object.assign(page, {move_to: '/home/user/new', ask_found: {path: '/home/user/new', is: 'none', why: ''}});
    assert.strictEqual(page.ask_refusal, 'There is no /home/user/new: make it first, with New folder.');
    await page.move();
    assert.deepStrictEqual(asked, []);
});

test('the folders copied into lately are offered next time, the newest first, five of them', async function (t) {
    const {page} = await page_open(t);
    for (const dir of ['/srv/1', '/srv/2', '/srv/3', '/srv/4', '/srv/5', '/srv/6', '/srv/3']) {
        await copied(page, 'server', dir);
    }
    page.mode_open('copy');
    assert.deepStrictEqual(page.copy_lately.map(v => [v.path, v.label]), [['/srv/3', 'Home server'], ['/srv/6', 'Home server'], ['/srv/5', 'Home server'], ['/srv/4', 'Home server'], ['/srv/2', 'Home server']]);
    page.lately_take(page.copy_lately[1]);
    assert.deepStrictEqual([page.copy_disk, page.copy_dir], ['server', '/srv/6']);

    await copied(page, 'laptop', '/home/user/media');
    page.path = '/home/user/media';
    page.mode_open('copy');
    assert.strictEqual(page.copy_lately[0].path, '/srv/3', 'not the folder shown, which is offered already');
    page.targets = [LAPTOP];
    assert.deepStrictEqual(page.copy_lately, [], 'nor one on a machine that is there no more');
});

test('with no room to keep them, or with something else kept there, there are none', async function (t) {
    const {page, storage} = await page_open(t);
    for (const kept of ['not json', '{}', '[{"disk": 1}, null]', '"text"']) {
        storage.set('serviceman.file_manager.lately', kept);
        page.mode_open('copy');
        assert.deepStrictEqual(page.copy_lately, [], kept);
    }
    await copied(page, 'server', '/srv/1');
    assert.strictEqual(storage.get('serviceman.file_manager.lately'), '[{"disk":"server","dir":"/srv/1"}]');
});

test('a machine that is away is said, and the copy to it goes all the same', async function (t) {
    const {page} = await page_open(t);
    page.mode_open('copy');
    Object.assign(page, {copy_disk: 'vps1', ask_found: {path: '/home/user', is: '', why: 'the machine is not connected'}});
    assert.deepStrictEqual([page.note_shown, page.ask_refusal], ['VPS is not connected now: the copy begins once it is back.', '']);
});

test('Copy to and Move to have the field in their bar', async function () {
    const file_manager = (await import('../ui/file_manager.js')).default;
    for (const [mode, label] of [['copy', 'The folder there'], ['move', 'The folder to move to']]) {
        const page = Object.assign({}, file_manager, {
            data: function () {
                return Object.assign(file_manager.data.call(this), {path: '/home/user', mode, chosen: {'notes.txt': true}, items: [{name: 'notes.txt', kind: 'file'}], copy_disk: 'server', copy_dir: '/srv', move_to: '/srv'});
            },
        });
        const html = await renderToString(createSSRApp(page, {base: '/laptop/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'laptop', targets: [LAPTOP, SERVER]}));
        const [input] = /<input[^>]*role="combobox"[^>]*>/.exec(html);
        assert.ok(input.includes(`aria-label="${label}"`) && input.includes('value="/srv/"'), input);
    }
});

// The laptop's /home/user with notes.txt ticked, and what is asked of the copies:
// {page, asked, storage}, storage what this browser keeps
async function page_open(t)
{
    const file_manager = (await import('../ui/file_manager.js')).default;
    const storage = new Map();
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {getItem: v => storage.has(v) ? storage.get(v) : null, setItem: (k, v) => storage.set(k, v)}});
    t.after(function () {
        delete globalThis.localStorage;
        if (before !== undefined) {
            Object.defineProperty(globalThis, 'localStorage', before);
        }
    });
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        if ((options === undefined) || (options.method !== 'POST')) {
            return {ok: true, status: 200, json: async () => ({items: [], paused: false})};
        }
        asked.push(JSON.parse(options.body));
        return {ok: true, status: 200, json: async () => (address.endsWith('/there') ? {files: null, there: 0, newer: 0, same: 0, taken: [], names: []} : {id: 'c0ffee'})};
    });
    const page = component_drive(file_manager, {base: '/laptop/fs', start: '', offline: false, transfers: '/api/v1/transfers', disk: 'laptop', targets: [LAPTOP, SERVER, VPS]});
    Object.assign(page, {path: '/home/user', items: [{name: 'notes.txt', kind: 'file'}], chosen: {'notes.txt': true}});
    page.$nextTick = function () {};
    return {page, asked, storage};
}

async function copied(page, disk, dir)
{
    page.chosen = {'notes.txt': true};
    page.mode_open('copy');
    Object.assign(page, {copy_disk: disk, copy_dir: dir});
    await page.copy_start();
}
