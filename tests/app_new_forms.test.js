const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const TAKEN = ['adminer', 'files', 'notes'];

// Each new name is said to be wrong where it is typed, in the words serviceman would refuse it in
test('a new app has a name serviceman takes, that no service has', async function () {
    const app_name_wrong = await page_import('app_name_wrong.js');
    assert.deepStrictEqual(['agency', 'my_app-2', '7'].map(v => app_name_wrong(v, TAKEN)), ['', '', '']);
    assert.strictEqual(app_name_wrong('', TAKEN), 'A name first');
    assert.strictEqual(app_name_wrong('notes', TAKEN), 'notes is taken: pick another name');
    for (const name of ['My App', 'Agency', '-a', '_a', 'a.b', 'a/b', 'ключ']) {
        assert.match(app_name_wrong(name, TAKEN), /^A name is small letters, digits, - and _/, name);
    }
});

test('a name comes from a file\'s, and from the first number free when it is taken', async function () {
    const app_name_free = await page_import('app_name_free.js');
    const app_name_of = await page_import('app_name_of.js');
    const app_name_wrong = await page_import('app_name_wrong.js');
    assert.deepStrictEqual(['My Notes', 'adminer-5.4.1', '__x__', '2', '---', 'фото', ''].map(v => app_name_of(v)), ['my-notes', 'adminer-5-4-1', 'x__', '2', 'app', 'app', 'app']);

    // One label of an address holds 63 letters, and a name cut there does not end in a hyphen
    assert.strictEqual(app_name_of('a'.repeat(200)), 'a'.repeat(63));
    assert.strictEqual(app_name_of(`${'a'.repeat(62)} b`), 'a'.repeat(62));
    assert.strictEqual(app_name_wrong(app_name_of('--Any Thing! (1)'), []), '');
    assert.deepStrictEqual([app_name_free('photos', TAKEN), app_name_free('files', TAKEN), app_name_free('files', TAKEN.concat(['files-2']))], ['photos', 'files-2', 'files-3']);
});

test('an app on a socket is asked its name and its file, and sent with both', async function (t) {
    const asks = api_mocked(t, () => [201, {name: 'my_agency', made: true, address: 'http://my-agency.localhost/', service: {}}]);
    const form = await form_of('app_socket_add.js', {folder: 'data'});
    assert.deepStrictEqual([form.step_ok, form.socket_default], [{ok: false, why: 'A name first'}, 'data/sockets/<name>.sock']);
    form.name = 'my_agency';
    assert.deepStrictEqual([form.step_ok.ok, form.socket_path], [true, 'data/sockets/my-agency.sock']);
    form.remote = 'laptop';
    assert.strictEqual(form.socket_path, '~/my-agency.sock');

    // A path typed for a machine is from its root or its agent's home; on serviceman's own side
    // one from nowhere is in its folder
    form.step = 1;
    form.socket = 'run/agency.sock';
    assert.deepStrictEqual(form.step_ok, {ok: false, why: 'Its path on laptop is from / or from ~/'});
    form.remote = '';
    assert.strictEqual(form.step_ok.ok, true);
    form.remote = 'laptop';
    form.socket = '~/run/agency.sock';
    assert.deepStrictEqual(form.lines.map(v => `${v.text}, ${v.note}`), ['my_agency, opens at my-agency.localhost', '~/run/agency.sock, on laptop']);

    await form.add();
    assert.deepStrictEqual(asks, [['PUT', '/api/v1/apps/my_agency/socket', '{"socket":"~/run/agency.sock","remote":"laptop"}']]);
    assert.deepStrictEqual(form.emitted.map(v => [v[0], v[1].address, v[1].socket, v[1].remote]), [['made', 'http://my-agency.localhost/', '~/run/agency.sock', 'laptop']]);
});

test('a file browser is asked its machine, its folder and its name, and sent with them', async function (t) {
    const asks = api_mocked(t, () => [201, {name: 'files-2', made: true}]);
    const form = await form_of('app_file_browser_add.js', {});
    assert.deepStrictEqual([form.remote, form.name, form.from, form.step_ok.ok], ['laptop', 'files-2', 'kept', true], 'ready as it opens, on the first machine online');
    form.from = 'machine';
    form.step = 1;
    assert.deepStrictEqual([form.step_ok, form.is_path_wrong], [{ok: false, why: 'A full path, like /srv/photos'}, false], 'not in red until something is typed');
    form.path = 'photos';
    assert.deepStrictEqual([form.step_ok.ok, form.is_path_wrong], [false, true]);
    form.path = '/srv/photos';
    await form.make();
    form.from = 'kept';
    form.busy = false;
    await form.make();
    assert.deepStrictEqual(asks, [
        ['PUT', '/api/v1/apps/files-2/file-browser', '{"remote":"laptop","path":"/srv/photos"}'],
        ['PUT', '/api/v1/apps/files-2/file-browser', '{"remote":"laptop","path":null}'],
    ]);
});

test('a machine that cannot run it is shown, says why, and is not the one picked', async function () {
    const browser = await form_of('app_file_browser_add.js', {tiles: [tile('laptop', false)]});
    assert.deepStrictEqual([browser.remote, browser.step_ok.why], ['', 'No machine can run it now: it needs one online']);
    const none = await form_of('app_file_browser_add.js', {tiles: []});
    assert.strictEqual(none.step_ok.why, 'No machine can run it now: it needs one online');

    // It went while the form was open
    const left = await form_of('app_file_browser_add.js', {});
    left.tiles = [tile('laptop', false), tile('vps1', true)];
    assert.strictEqual(left.step_ok.why, 'laptop is offline: another machine');

    const php = await form_of('app_php_add.js', {given: null, remotes: [remote('server', null), remote('laptop', '/var/run/docker.sock')], tiles: [tile('phone', false), tile('server', true), tile('laptop', true)]});
    assert.deepStrictEqual(php.machines.map(v => [v.value, v.away, v.why]), [['phone', true, 'offline'], ['server', true, 'with no docker its agent reaches'], ['laptop', false, '']]);
    assert.strictEqual(php.remote, 'laptop');
});

// Dropped on Services, the file is a step done; opened by its address, after a reload, it is asked for
test('a PHP app starts at its machine with a file, and at its file without', async function (t) {
    const asks = api_mocked(t, () => [201, {name: 'adminer-2', made: true}]);
    const file = new File(['<?php\nnamespace Adminer;\n'], 'adminer.php');
    const form = await form_of('app_php_add.js', {given: file});
    await file.text();
    await new Promise(v => setImmediate(v));
    assert.deepStrictEqual([form.step, form.name, form.is_adminer, form.step_ok.ok], [1, 'adminer-2', true, true]);
    await form.make();
    assert.deepStrictEqual(asks, [['PUT', '/api/v1/apps/adminer-2/php?remote=laptop&file=adminer.php', file]]);

    const empty = await form_of('app_php_add.js', {given: null});
    assert.deepStrictEqual([empty.step, empty.name, empty.step_ok.why], [0, '', 'A .php file first']);
    await empty.file_take(new File(['<?php'], 'status.php'));
    assert.deepStrictEqual([empty.name, empty.is_adminer, empty.step_ok.ok], ['status', false, true]);

    // The name follows the file until it is typed
    empty.name_typed('mine');
    await empty.file_take(new File(['<?php'], 'other.php'));
    assert.strictEqual(empty.name, 'mine');

    // serviceman takes no space in it: said at its step, never after the others
    const odd = await form_of('app_php_add.js', {given: new File(['<?php'], 'my page.php')});
    assert.deepStrictEqual([odd.step, odd.step_ok.why], [0, 'my page.php is not taken: one .php file, its name letters, digits, ., - and _']);
});

// The address is the one thing to paste: the name comes from it until another is typed, and Enter
// makes the app
test('an app from GitHub is asked its address and its name, and sent with both', async function (t) {
    let answer = [404, {error: 'GitHub has no public repository you/gamse'}];

    const asks = api_mocked(t, () => answer);
    const form = await form_of('app_github_add.js', {});
    assert.deepStrictEqual([form.step_ok, form.name, form.is_address_wrong], [{ok: false, why: 'A repository first'}, '', false], 'not in red until something is typed');
    form.address = 'https://gitlab.com/you/games';
    form.go_on();
    assert.deepStrictEqual([form.step, form.is_address_wrong, form.step_ok.why], [0, true, 'An address on GitHub, like https://github.com/you/games']);
    const names = [];
    for (const address of ['https://github.com/you/My.Games', 'you/notes', 'https://github.com/you/games/tree/main', 'https://github.com/you/games/tree/main/arcade/snake', 'https://github.com/you/gamse']) {
        form.address = address;
        names.push(form.name);
    }
    assert.deepStrictEqual(names, ['my-games', 'notes-2', 'games', 'snake', 'gamse'], 'the last folder of the address, or the repository; the first number free when it is taken');
    form.go_on();
    assert.deepStrictEqual([form.step, form.step_ok.ok, asks], [1, true, []]);

    // Refused, it is all there to be corrected, and the name still comes from the address
    await form.make();
    assert.deepStrictEqual([form.note, form.busy, form.address, form.emitted], ['GitHub has no public repository you/gamse', false, 'https://github.com/you/gamse', []]);
    form.address = 'github.com/you/games/';
    assert.deepStrictEqual(form.lines.map(v => [v.text, v.note]), [['you/games', ''], ['games', 'opens at games.localhost']]);
    answer = [201, {name: 'games', made: true}];
    const making = form.make();

    // serviceman lists it before it answers: it is no other app of that name
    form.names = TAKEN.concat(['games']);
    assert.deepStrictEqual([form.busy, form.name, form.name_wrong], [true, 'games', '']);
    await form.make();
    await making;
    assert.deepStrictEqual(asks, [
        ['PUT', '/api/v1/apps/gamse/github', '{"address":"https://github.com/you/gamse"}'],
        ['PUT', '/api/v1/apps/games/github', '{"address":"https://github.com/you/games"}'],
    ], 'sent once, whoever presses twice');
    assert.deepStrictEqual(form.emitted, [['made', {name: 'games', made: true}]]);

    // A name typed is kept, whatever the address becomes; one that is taken is not sent
    const typed = await form_of('app_github_add.js', {});
    typed.address = 'you/games';
    typed.name_typed = 'notes';
    typed.mode = 'page';
    typed.go_on();
    assert.strictEqual(typed.note, 'notes is taken: pick another name');
    typed.name_typed = 'play';
    typed.address = 'you/other';
    typed.go_on();
    assert.deepStrictEqual(asks[2], ['PUT', '/api/v1/apps/play/github', '{"address":"https://github.com/you/other"}']);
});

test('a private repository is taken with a token, and the link to make one has its form filled in', async function (t) {
    const asks = api_mocked(t, () => [201, {name: 'notes-2', made: true}]);
    const form = await form_of('app_github_add.js', {});
    form.address = 'https://github.com/you/notes/tree/main/pages';
    form.token = 'github_pat_1';
    form.name_typed = 'pages';
    await form.make();
    assert.deepStrictEqual(asks, [['PUT', '/api/v1/apps/pages/github', '{"address":"https://github.com/you/notes/tree/main/pages","token":"github_pat_1"}']]);

    const github_token_address = await page_import('github_token_address.js');
    const address = new URL(github_token_address(form.given, Date.UTC(2030, 0, 2, 12)));
    assert.strictEqual(address.origin + address.pathname, 'https://github.com/settings/personal-access-tokens/new');
    assert.deepStrictEqual(Object.fromEntries(address.searchParams), {
        name: 'serviceman notes 2030-01-02',
        description: 'serviceman takes the new versions of you/notes with it',
        target_name: 'you',
        expires_in: '366',
        contents: 'read',
    });
    const long = new URL(github_token_address({owner: 'you', repo: 'a-name-of-a-repository-that-goes-on'}, Date.UTC(2030, 0, 2, 12)));
    assert.strictEqual(long.searchParams.get('name').length, 40, 'GitHub takes no longer one');
    assert.match(long.searchParams.get('name'), / 2030-01-02$/);
});

// What serviceman refuses is said in the form, everything typed as it was, to be sent again
test('a refusal is said in the form, which stays', async function (t) {
    api_mocked(t, () => [409, {error: 'laptop is offline'}]);
    for (const [name, sent] of [['app_socket_add.js', 'add'], ['app_file_browser_add.js', 'make'], ['app_php_add.js', 'make']]) {
        const form = await form_of(name, {given: new File(['<?php'], 'status.php'), folder: 'data'});
        form.name = 'agency';
        await form[sent]();
        assert.deepStrictEqual([form.note, form.busy, form.name, form.emitted], ['laptop is offline', false, 'agency', []], name);
    }
});

test('Enter goes to the next step, stops at one that waits, and makes it where all are on one page', async function (t) {
    const asks = api_mocked(t, () => [201, {}]);
    const form = await form_of('app_file_browser_add.js', {});
    form.go_on();
    form.from = 'machine';
    form.go_on();
    assert.strictEqual(form.step, 1, 'its path is asked first');
    form.path = '/srv/photos';
    form.go_on();
    assert.strictEqual(form.step, 2);
    form.mode = 'page';
    form.path = '';
    form.go_on();
    assert.deepStrictEqual([form.note, asks], ['A full path, like /srv/photos', []]);
    form.path = '/srv/photos';
    form.go_on();
    assert.strictEqual(asks.length, 1);
});

// Each has an address under Services; one there is no form for is said to be none, as on any list
test('Services knows its forms\' addresses from any other under it', async function (t) {
    const page_under = await page_import('page_under.js');
    const service_drop = await page_import('service_drop.js');
    t.after(() => page_under.back_to([]));
    const drop = component_drive(service_drop, {state: {services: [], remotes: []}});
    const missing = [];
    for (const at of [[], ['new', 'socket'], ['new', 'file-browser'], ['new', 'github'], ['new', 'php'], ['new', 'toString'], ['new', 'zip'], ['new']]) {
        page_under.back_to(at);
        if (drop.missing !== null) {
            missing.push(at.join('/'));
        }
    }
    assert.deepStrictEqual(missing, ['new/toString', 'new/zip', 'new']);
});

async function page_import(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}

// A form as Services gives it: laptop online with docker, beside what `props` says otherwise
async function form_of(name, props)
{
    const form = await page_import(name);
    const out = component_drive(form, Object.assign({remotes: [remote('laptop', '/var/run/docker.sock')], tiles: [tile('laptop', true)], names: TAKEN, suffix: 'localhost'}, props));
    if (form.created !== undefined) {
        form.created.call(out);
    }
    return out;
}

function tile(name, is_online)
{
    return {value: name, title: name, icon: '', dot: is_online ? 'on' : 'off', lines: ['1 service'], meter: null, away: (is_online === false)};
}

function remote(name, docker)
{
    return {name, phase: 'online', machine: {docker}};
}

// serviceman's answer to whatever is asked, [status, body]; what was asked is kept in order:
// [method, address, body]
function api_mocked(t, answered)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        out.push([options.method, address, options.body]);
        const [status, body] = answered();
        return {ok: (status < 400), status, json: async () => body};
    });
    return out;
}
