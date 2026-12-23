const asks_taken = require('./asks_taken');
const assert = require('assert');
const component_drive = require('./component_drive');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The folders a machine's agent reads are a table, a row each, with the service its lines are
// about and whether it can be read
test('Log folders: a row each, its service, and how it stands as the machine last said', async function () {
    const dirs = [{path: '/var/log/nginx/*.log', service: null}, {path: '/srv/shop/logs', service: 'shop'}];
    const status = {collecting: true, files: 1, dir_errors: {'/srv/shop/logs': 'EACCES: permission denied'}};
    const page = await folders_of({logs: 'all', dirs, status});
    assert.deepStrictEqual(page.rows.map(v => [v.path, v.service_now, v.state.tone, v.state.text, v.why]), [
        ['/var/log/nginx/*.log', 'nginx', 'run', 'reading', ''],
        ['/srv/shop/logs', 'shop', 'bad', 'cannot be read', 'EACCES: permission denied'],
    ]);
    assert.deepStrictEqual(page.foot.map(v => v.text), ['2 folders', '1 file read']);

    const said = [];
    for (const [phase, logline] of [['offline', {logs: 'all', status}], ['online', {logs: 'off', status: null}], ['online', {logs: 'all', status: null}], ['online', {logs: 'all', status: {collecting: false}}], ['online', {logs: 'all', status: {collecting: true}}]]) {
        const one = await folders_of(Object.assign({dirs}, logline), phase);
        said.push([one.rows[1].state.text, one.foot.map(v => v.text).join(' · ')]);
    }
    assert.deepStrictEqual(said, [
        ['offline', '2 folders · 1 file read'],
        ['off', '2 folders'],
        ['not read yet', '2 folders'],
        ['not read yet', '2 folders'],
        ['reading', '2 folders'],
    ]);
    assert.strictEqual((await folders_of({logs: 'all', dirs: [], status: null})).foot, null);
});

test('Log folders: one is read no more, the others stay as they were', async function (t) {
    const asks = asks_taken(t, [[404, {error: 'no remote named vps1'}], [200, {}]]);
    const page = await folders_of({logs: 'all', dirs: [{path: '/a', service: null}, {path: '/b', service: 'shop'}], status: null});
    await page.drop(page.rows[0]);
    assert.deepStrictEqual([page.note, page.busy], ['no remote named vps1', false]);
    await page.drop(page.rows[0]);
    assert.deepStrictEqual([page.note, asks[1]], ['', ['PUT', '/api/v1/remotes/vps1/logs', {dirs: [{path: '/b', service: 'shop'}]}]]);
});

test('Add a folder: a path the agent can read, not one it reads already, and a service', async function (t) {
    const asks = asks_taken(t, [[200, {}]]);
    const dirs = [{path: '/var/log/nginx', service: null}];
    const {vm: form, emitted} = await form_live(t, {remote: 'vps1', dirs});
    const said = [];
    for (const folder of ['', 'var/log', '~nginx/logs', '/var/*/nginx', '/var/log/nginx', '/*.log', '/var/log/nginx/*.log', '~/app/logs/']) {
        form.path = folder;
        said.push([form.step_ok.why, form.service_auto, form.files_line]);
    }
    const wrong = 'A path from / or ~/ on this machine';
    assert.deepStrictEqual(said, [
        ['A folder first', '', 'no folder yet'],
        [wrong, 'log', 'no folder yet'],
        [wrong, 'logs', 'no folder yet'],
        ['A * goes in the last part alone, like /var/log/nginx/*.log', 'nginx', 'no folder yet'],
        ['It is read already', 'nginx', 'no folder yet'],
        ['', '', 'every *.log in /'],
        ['', 'nginx', 'every *.log in /var/log/nginx'],
        ['', 'logs', 'every file in ~/app/logs/'],
    ]);

    // A folder with no name of its own has to be given a service, and nothing goes out before
    form.path = '/*.log';
    form.keydown_enter();
    assert.deepStrictEqual([form.step, form.step_ok.why], [1, 'A service first: this folder has no name of its own']);
    form.service = 'my shop';
    await form.save();
    assert.deepStrictEqual([form.note, form.bad, asks.length], ['Letters, digits, - . and _, a letter or a digit first', true, 0]);
    form.service = 'shop';
    await form.save();
    assert.deepStrictEqual(asks, [['PUT', '/api/v1/remotes/vps1/logs', {dirs: [{path: '/var/log/nginx', service: null}, {path: '/*.log', service: 'shop'}]}]]);
    assert.deepStrictEqual(emitted, [['saved', '/*.log']]);
});

test('A folder changed on its page is written in its place, its own path no trouble', async function (t) {
    const asks = asks_taken(t, [[200, {}], [200, {}]]);
    const dirs = [{path: '/a', service: null}, {path: '/b', service: 'shop'}, {path: '/c', service: null}];
    const {vm: form} = await form_live(t, {remote: 'vps1', dirs, folder: dirs[1]});
    assert.deepStrictEqual([form.mode_now, form.path, form.service, form.step_ok.ok], ['page', '/b', 'shop', true]);
    form.service = '';
    await form.save();
    form.path = '/d/logs';
    await form.save();
    assert.deepStrictEqual(asks.map(v => v[2].dirs), [
        [{path: '/a', service: null}, {path: '/b', service: null}, {path: '/c', service: null}],
        [{path: '/a', service: null}, {path: '/d/logs', service: null}, {path: '/c', service: null}],
    ]);
});

async function folders_of(logline, phase = 'online')
{
    const log_folders = (await import(path.join(PUBLIC, 'log_folders.js'))).default;
    return component_drive(log_folders, {view: {name: 'vps1', phase, logline: Object.assign({viewer: null}, logline)}});
}

// The form of a folder, its watchers running
async function form_live(t, props)
{
    const form = (await import(path.join(PUBLIC, 'log_folder_form.js'))).default;
    const out = component_live(Object.assign({}, form, {mounted: undefined}), props);
    t.after(out.close);
    return out;
}
