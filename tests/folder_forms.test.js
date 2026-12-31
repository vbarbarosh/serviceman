const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {registerHooks} = require('node:module');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const REMOTES = ['laptop', 'server'].map(v => ({name: v, title: '', phase: 'online', tags: [], machine: {user: 'user', services: '/home/user/services'}, logline: {endpoint: null}}));
const STATE = {state_dir: 'data', remotes: REMOTES, forwards: [], mounts: [], services: []};
const TILES = REMOTES.map(v => ({value: v.name, title: v.name, away: false, icon: ''}));
const NOTES = {name: 'notes', type: 'shell', command: 'bin/run', cwd: '/srv/notes', remotes: ['laptop'], publish: {host: 'notes.localhost', port: 8080}};

// file_manager/... is a page's address: its file is in the module's ui folder
registerHooks({
    resolve: (spec, context, next) => next(spec.startsWith('file_manager/') ? path.join(__dirname, '..', 'modules', 'file_manager', 'ui', spec.slice(13)) : spec, context),
});

// A path of one machine typed by heart goes wrong in one letter
test('every form that asks for a folder of a machine offers that machine\'s folders', async function () {
    const app = {name: 'notes', type: 'shell', remotes: ['laptop'], runs_in: 'host', folders: [{path: '/srv/notes', env: 'FILES_DIR'}]};
    const service = {remotes: REMOTES, names: ['notes'], walls: [], tied: [], forward_labels: [], port: 3000, redir: null, stands: '', remote: null};
    for (const [file, props, data, asked] of [
        ['mount_form.js', {mount: null, state: STATE}, {mode: 'page', fresh: fresh_of({from_remote: 'laptop', to_remote: 'server'})}, ['mnt-from laptop', 'mnt-to server']],
        ['shared_mount_fields.js', {remote: 'laptop', path: '/srv/team', mode: 'rw'}, {}, ['sf-path laptop']],
        ['log_folder_form.js', {remote: 'laptop', dirs: []}, {}, ['log-folder-path laptop']],
        ['app_file_browser_add.js', {tiles: TILES, names: [], suffix: 'localhost'}, {from: 'machine', step: 1}, ['app-new-path laptop']],
        ['app_data_tab.js', {app, host: 'notes.localhost'}, {}, ['The folder on its machine laptop']],
        ['service_form.js', Object.assign({original: NOTES, source: null, start: ''}, service), {editing: 'runs', cmd: {text: NOTES.command}}, ['svc-cwd laptop']],
        ['service_form.js', Object.assign({original: null, source: NOTES, start: ''}, service), {}, ['Folder laptop']],
    ]) {
        assert.deepStrictEqual(await folders_asked(file, props, data), asked, file);
    }
});

test('a folder of serviceman\'s own, on no machine, is written as before', async function () {
    assert.deepStrictEqual(await folders_asked('mount_form.js', {mount: null, state: STATE}, {mode: 'page', fresh: fresh_of({from_remote: ':here', to_remote: 'laptop'})}), ['mnt-to laptop']);
});

// "is not there", "is a file": told in the form, where it is mended, not by the machine later
test('a form says what is at the folder before it is sent, and only of the folder it has', async function () {
    const folder_found_said = await page_import('folder_found_said.js');
    for (const [is, why, none_says, said] of [
        ['dir', '', 'nothing is read', null],
        ['', 'the machine is not connected', 'nothing is read', null],
        ['none', '', '', null],
        ['none', '', 'nothing is read', {text: '/srv/x is not there: nothing is read', tone: 'warn'}],
        ['file', '', '', {text: '/srv/x is a file: pick a folder', tone: 'bad'}],
        ['not_empty', '', '', {text: '/srv/x has files of its own: nothing is mounted over them', tone: 'warn'}],
        ['closed', 'permission denied', '', {text: '/srv/x cannot be read: permission denied', tone: 'warn'}],
    ]) {
        assert.deepStrictEqual(folder_found_said({path: '/srv/x', is, why}, '/srv/x', none_says), said, is);
    }
    assert.strictEqual(folder_found_said({path: '/srv/x', is: 'file', why: ''}, '/srv/xy', ''), null, 'more is written since');
    assert.strictEqual(folder_found_said(null, '/srv/x', ''), null);
});

test('a mount from a folder that is not there may be made and is warned of, one from a file may not', async function () {
    const form = component_drive(await page_import('mount_form.js'), {mount: null, state: STATE});
    Object.assign(form.fresh, {from_remote: 'laptop', from: '/home/user/Picture'});
    form.from_found = {path: '/home/user/Picture', is: 'none', why: ''};
    assert.deepStrictEqual(form.from_says, {text: '/home/user/Picture is not there: nothing is mounted until it is there', bad: false, warn: true});
    assert.strictEqual(form.step_ok.ok, true);
    form.from_found = {path: '/home/user/Picture', is: 'file', why: ''};
    assert.deepStrictEqual(form.step_ok, {ok: false, why: '/home/user/Picture is a file: pick a folder'});

    Object.assign(form.fresh, {from: '/home/user/Pictures', to_remote: 'server', to: '/mnt/photos'});
    form.to_found = {path: '/mnt/photos', is: 'none', why: ''};
    assert.strictEqual(form.to_says.text, 'mounted at /mnt/photos; a folder with files of its own is left as it is', 'it is made');
    form.to_found = {path: '/mnt/photos', is: 'not_empty', why: ''};
    assert.deepStrictEqual([form.to_says.warn, form.ready], [true, true]);
});

// "nothing is mounted over them", said of the files the mount itself shows there
test('the folder a mount has now is not said to be full of files, and another one is', async function () {
    const mount = {label: 'photos', from: {here: false, remote: 'server', path: '/srv/photos'}, to: {remote: 'laptop', path: '/home/user/Photos'}, mode: 'ro'};
    const form = component_drive(await page_import('mount_form.js'), {mount, state: STATE});
    assert.strictEqual(form.to_own, '/home/user/Photos');
    form.fresh.to_remote = 'server';
    assert.strictEqual(form.to_own, '', 'that path of another machine is not it');
    assert.strictEqual(component_drive(await page_import('mount_form.js'), {mount: null, state: STATE}).to_own, '');

    const shared = await page_import('shared_mount_form.js');
    for (const [changed, own] of [[{remote: 'laptop', path: '/srv/team', mode: 'rw'}, '/srv/team'], [null, '']]) {
        const given = [];
        const fields = {
            props: ['remote', 'own', 'path', 'mode'],
            render: function () {
                given.push(this.own);
                return null;
            },
        };
        const form_shared = Object.assign({}, shared, {components: Object.assign({}, shared.components, {'shared-mount-fields': fields})});
        await renderToString(createSSRApp(form_shared, {folder: 'team', mount: changed, tiles: []}));
        assert.deepStrictEqual(given, [own]);
    }
});

test('a log folder says which of its files are read, and how one file is read alone', async function () {
    const log_files_said = await page_import('log_files_said.js');
    for (const [names, pattern, said] of [
        [['error.log', 'access.log', 'access.log.2.gz', '.swp'], '', '2 files to read: access.log, error.log'],
        [['app.log', 'app.log.1', 'notes.txt'], 'app.log*', '2 files fit: app.log, app.log.1'],
        [['a.log', 'aXlog'], '*.log', '1 file fits: a.log'],
        [['10', '9', '1', '2', '3'], '', '5 files to read: 1, 2, 3 and 2 more'],
        [[], '', 'No file in it to read yet.'],
        [['old.gz'], '*.log', 'No file in it fits *.log yet.'],
    ]) {
        assert.strictEqual(log_files_said(names, pattern), said);
    }

    // The agent leaves the same ones out
    const [, agent_skips] = /RE_SKIPPED = \/(.*)\/i;/.exec(fs.readFileSync(path.join(__dirname, '..', 'src', 'agent', 'src', 'logline_files.js'), 'utf8'));
    const page = fs.readFileSync(path.join(PUBLIC, 'log_files_said.js'), 'utf8');
    assert.ok(page.includes(agent_skips), agent_skips);

    const form = component_drive(await page_import('log_folder_form.js'), {remote: 'server', dirs: []});
    Object.assign(form, {path: '/var/log/syslog', found: {path: '/var/log/syslog', is: 'file', why: ''}});
    assert.deepStrictEqual(form.step_ok, {ok: false, why: 'A file, not a folder: to read it alone, write /var/log/syslog*'});
    Object.assign(form, {path: '/var/log/ngin', found: {path: '/var/log/ngin', is: 'none', why: ''}});
    assert.deepStrictEqual([form.step_ok.ok, form.path_found.text], [true, '/var/log/ngin is not there: it is read once it is there']);
});

test('an app\'s folder is kept once, when it is no longer being written, and never a file', async function (t) {
    const written = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        if (url === '/api/v1/config') {
            return new Response(JSON.stringify({text: JSON.stringify({services: [{name: 'notes', type: 'shell'}]})}), {status: 200});
        }
        written.push(JSON.parse(options.body).service.folders);
        return new Response('{}', {status: 200});
    });
    const app = {name: 'notes', type: 'shell', remotes: ['laptop'], runs_in: 'host', folders: [{path: '/srv/notes', env: 'FILES_DIR'}]};
    const tab = component_drive(await page_import('app_data_tab.js'), {app, host: 'notes.localhost'});
    const [folder] = tab.folders;
    async function told(at, is) {
        folder.path = at;
        await tab.path_found(folder, {path: at, is, why: ''});
        await new Promise(v => setImmediate(v));
        return tab.folder_says(folder);
    }
    await told('/srv/notes', 'dir');
    assert.deepStrictEqual(written, [], 'the one it has');
    assert.strictEqual((await told('/srv/notes.txt', 'file')).tone, 'bad');
    assert.deepStrictEqual(written, []);

    // Once while the machine looks, and not again when it has
    await told('/srv/media', '');
    await told('/srv/media', 'dir');
    assert.deepStrictEqual(written, [[{path: '/srv/media', env: 'FILES_DIR'}]]);
});

test('a program\'s working directory says what comes of one that is not there', async function () {
    const service_form = await page_import('service_form.js');
    for (const [cwd, install, image, said] of [
        ['/srv/ap', '', '', {text: '/srv/ap is not there: the program does not start until it is there', tone: 'warn'}],
        ['/srv/ap', '', 'node:26', {text: '/srv/ap is not there: docker will make it, empty', tone: 'warn'}],
        // It is made for the install line
        ['/srv/ap', 'git clone .', '', null],
        // A folder of serviceman's own
        ['', '', '', null],
        // The program would be started in a folder called ~
        ['~/ap', '', '', {text: 'Write it from /: ~ is not the home folder here.', tone: 'warn'}],
    ]) {
        const m = {cwd, install, image};
        const cwd_none = service_form.computed.cwd_none.call({m});
        assert.deepStrictEqual(service_form.computed.cwd_says.call({m, cwd_none, cwd_found: {path: '/srv/ap', is: 'none', why: ''}}), said, `${cwd} ${install} ${image}`);
    }

    const machine = service_form.computed.cwd_machine;
    assert.deepStrictEqual(['laptop', '#gpu', ''].map(v => machine.call({m: {places: [{text: v}]}})), ['laptop', '', '']);
});

// The folder fields a form is drawn with, each by its id, or its label where it has none, and the
// machine whose folders it offers
async function folders_asked(file, props, data)
{
    const out = [];
    const field = {
        inheritAttrs: false,
        props: ['base'],
        render: function () {
            const [, machine] = /^\/api\/v1\/remotes\/(.+)\/fs$/.exec(this.base);
            out.push(`${this.$attrs.id || this.$attrs['aria-label']} ${machine}`);
            return null;
        },
    };
    const form = with_data(await page_import(file), data);
    form.components = Object.assign({}, form.components, {'folder-field': field});
    await renderToString(createSSRApp(form, props));
    return out;
}

function fresh_of(given)
{
    return Object.assign({label: '', from_remote: '', from: '', to_remote: '', to: '', mode: 'ro'}, given);
}

function with_data(component, data)
{
    return Object.assign({}, component, {
        data: function () {
            return Object.assign(component.data.call(this), data);
        },
    });
}

async function page_import(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}
