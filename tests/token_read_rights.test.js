const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const module_mount_of = require('../src/main/src/helpers/module_mount_of');
const os = require('os');
const path = require('path');
const profile_from_db = require('../src/main/src/helpers/profile_from_db');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const TOKEN_LAPTOP = 'cccccccccccccccccccccccccccccccc';
const TOKEN_VPS1 = 'dddddddddddddddddddddddddddddddd';
const TOKEN_VPS2 = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

// The author's case: a section of serviceman given read only. Files, the forwards and the apps
// each have a read alone, under the right that reads and writes the same, so a token made
// before the read alone was keeps doing both with the right it has.
test('a read alone is under the right that reads and writes the same, and opens reads alone', function () {
    function right(method, asked) {
        const found = control_route_right(method, asked);
        return (found === null) ? null : [found.right, found.under];
    }
    for (const [method, tail] of [['GET', ''], ['GET', '/'], ['HEAD', '/file/home/user/a.txt'], ['GET', '/file/home/user/a.txt'], ['GET', '/tar'], ['GET', '/watch'], ['GET', '/room']]) {
        assert.deepStrictEqual(right(method, `/api/v1/remotes/vps1/fs${tail}`), ['files_read', 'files'], `${method} fs${tail}`);
    }
    for (const [method, tail] of [['POST', '/upload'], ['POST', '/upload/tar'], ['GET', '/upload/part'], ['POST', '/upload/part'], ['POST', '/upload/finish'], ['POST', '/upload/cancel'], ['POST', '/mkdir'], ['POST', '/rename'], ['POST', '/delete']]) {
        assert.deepStrictEqual(right(method, `/api/v1/remotes/vps1/fs${tail}`), ['files', null], `${method} fs${tail}`);
    }
    assert.strictEqual(right('PUT', '/api/v1/remotes/vps1/fs/anything/at/all'), null, 'what the File Manager does not name is no one\'s but the owner\'s');
    assert.deepStrictEqual(right('GET', '/api/v1/forwards'), ['forwards_read', 'forwards']);
    assert.deepStrictEqual(right('PUT', '/api/v1/forwards'), ['forwards', null]);
    assert.deepStrictEqual(right('GET', '/api/v1/apps'), ['apps_read', ['apps', 'app_folders']]);
    assert.deepStrictEqual(right('PUT', '/api/v1/apps/notes'), ['apps', null]);
    assert.deepStrictEqual(right('PUT', '/api/v1/apps/notes/socket'), ['apps', null]);

    // Every right a module gives under another opens a read and nothing else
    for (const mount of module_mount_of.MODULE_MOUNTS) {
        const given = [];
        for (const kind of mount.manifest.kinds) {
            given.push([(kind.read === undefined) ? undefined : kind.read.right, ['GET']]);
            for (const command of kind.commands) {
                given.push([command.right, ['POST']]);
            }
        }
        for (const door of mount.manifest.doors) {
            given.push([door.right, door.methods]);
        }
        for (const [item, methods] of given) {
            if ((item !== undefined) && (item.under !== undefined)) {
                assert.deepStrictEqual(methods, ['GET'], `${mount.manifest.module}: ${item.right} opens ${methods.join(', ')}`);
            }
        }
    }
});

test('a token with a read alone reads the forwards of its machines and writes none; one with the forwards right does both, as before', async function (t) {
    const owners = [
        {label: 'loki', from: {remote: 'vps1', port: 3100}, to: {remote: 'laptop', socket: '~/repos/loki.sock'}},
        {label: 'db on vps2', from: {remote: 'vps2', port: 5432}, to: {remote: 'laptop', port: 5432}},
    ];
    const running = await serviceman_start(t, {forwards: owners});
    const looker = await token_make(running, {label: 'a looker', remotes: ['laptop', 'vps1'], rights: ['forwards_read']});
    const writer = await token_make(running, {label: 'a writer', remotes: ['laptop', 'vps1'], rights: ['forwards']});

    const read = await call(running, 'GET', '/api/v1/forwards', null, looker.token);
    assert.strictEqual(read.status, 200, read.body);
    assert.deepStrictEqual(JSON.parse(read.body).forwards, [owners[0]], 'those between its machines alone');
    const write = await call(running, 'PUT', '/api/v1/forwards', {forwards: []}, looker.token);
    assert.deepStrictEqual([write.status, JSON.parse(write.body).error], [403, 'the token "a looker" may not write the forwards']);
    assert.deepStrictEqual(config_kept(running).forwards, owners, 'and the file is as it was');

    // The right made before the read alone was reads and writes
    assert.deepStrictEqual(JSON.parse((await call(running, 'GET', '/api/v1/forwards', null, writer.token)).body).forwards, [owners[0]]);
    const its = {label: 'grafana', from: {remote: 'laptop', port: 3000}, to: {remote: 'vps1', port: 3000}};
    const written = await call(running, 'PUT', '/api/v1/forwards', {forwards: [owners[0], its]}, writer.token);
    assert.strictEqual(written.status, 200, written.body);
    assert.deepStrictEqual(config_kept(running).forwards.map(v => v.label), ['loki', 'grafana', 'db on vps2']);

    // Given the read alone instead, it reads them still, and the forward it asked for is set aside
    const narrowed = await call(running, 'PUT', `/api/v1/tokens/${writer.item.id}`, {label: 'a writer', remotes: ['laptop', 'vps1'], rights: ['forwards_read']}, running.owner);
    assert.deepStrictEqual(JSON.parse(narrowed.body).forwards_set_aside, ['grafana']);
    assert.ok(running.app.log_lines.some(v => /\[forward_set_aside\] forward=grafana token="a writer" reason="its token may no longer write the forwards"/.test(v)));
    assert.strictEqual((await call(running, 'GET', '/api/v1/forwards', null, writer.token)).status, 200);
    assert.strictEqual((await call(running, 'PUT', '/api/v1/forwards', {forwards: []}, writer.token)).status, 403);
});

test('a token with a read alone lists the apps and sends none; one with the apps right does both, as before', async function (t) {
    const running = await serviceman_start(t, {});
    assert.strictEqual((await app_put(running, 'wiki', running.owner)).status, 201);
    const looker = await token_make(running, {label: 'a looker', remotes: [], rights: ['apps_read'], apps_own: true});
    assert.strictEqual(looker.item.apps_own, false, 'kept to the apps it makes is of a token that makes them');

    const listed = await call(running, 'GET', '/api/v1/apps', null, looker.token);
    assert.strictEqual(listed.status, 200, listed.body);
    assert.deepStrictEqual(JSON.parse(listed.body).apps.map(v => v.name), ['wiki']);
    const sent = await app_put(running, 'notes', looker.token);
    assert.deepStrictEqual([sent.status, JSON.parse(sent.body).error], [403, 'the token "a looker" may not send an app of files']);
    const socket = await call(running, 'PUT', '/api/v1/apps/notes/socket', {socket: 'sockets/notes.sock'}, looker.token);
    assert.deepStrictEqual([socket.status, JSON.parse(socket.body).error], [403, 'the token "a looker" may not add an app on a socket']);
    assert.strictEqual(running.app.service_by_name.notes, undefined);

    const sender = await token_make(running, {label: 'a sender', remotes: [], rights: ['apps']});
    assert.strictEqual((await app_put(running, 'notes', sender.token)).status, 201);
    assert.deepStrictEqual(JSON.parse((await call(running, 'GET', '/api/v1/apps', null, sender.token)).body).apps.map(v => v.name), ['wiki', 'notes']);
});

// The files of a machine not connected: a request the token may make goes on to the route and
// hears the machine is away; one it may not is a 403 that says so
test('a token with a read alone is let in to read the files, refused every write, and kept within its folders as the files right is', async function (t) {
    const running = await serviceman_start(t, {});
    const none = await call(running, 'POST', '/api/v1/tokens', {label: 'no folder', remotes: ['vps1'], rights: ['files_read']}, running.owner);
    assert.deepStrictEqual([none.status, JSON.parse(none.body).error], [400, 'the files right, files_read and terminals_fenced are of 1 to 20 folders, such as ~/notes or /srv/data, each one line of up to 500 characters']);
    const looker = await token_make(running, {label: 'a looker', remotes: ['vps1'], rights: ['files_read'], folders: ['~/notes']});
    const writer = await token_make(running, {label: 'a writer', remotes: ['vps1'], rights: ['files'], folders: ['~/notes']});
    assert.deepStrictEqual(looker.item.folders, ['~/notes']);

    for (const [method, tail] of [['GET', '?path=~/notes'], ['GET', '/file/home/user/notes/a.txt'], ['GET', '/tar?dir=~/notes&names=a.txt'], ['GET', '/room']]) {
        const answer = await call(running, method, `/api/v1/remotes/vps1/fs${tail}`, null, looker.token);
        assert.deepStrictEqual([answer.status, JSON.parse(answer.body).error], [409, 'vps1 is not connected'], `${method} fs${tail}`);
    }
    for (const [method, tail] of [['POST', '/upload?dir=~/notes&name=a.txt'], ['POST', '/mkdir'], ['POST', '/rename'], ['POST', '/delete'], ['GET', '/upload/part']]) {
        const answer = await call(running, method, `/api/v1/remotes/vps1/fs${tail}`, null, looker.token);
        assert.deepStrictEqual([answer.status, JSON.parse(answer.body).error], [403, 'the token "a looker" may not write the files'], `${method} fs${tail}`);
        const before = await call(running, method, `/api/v1/remotes/vps1/fs${tail}`, null, writer.token);
        assert.strictEqual(before.status, 409, `the files right writes as it did: ${method} fs${tail}`);
    }
    assert.ok(running.app.log_lines.some(v => /\[control_token_refused\] .*token="a looker" method=POST path=\/api\/v1\/remotes\/vps1\/fs\/mkdir reason="may not write the files"/.test(v)));
});

// The Tokens page gives rights by section, a level of each at once, and its rights one by one apart. Its
// sections are the page's own, held here against the server's.
test('the page\'s sections hold every right once, each read opens reads alone, and a level is what its rights make it', async function () {
    const {token_sections, token_level_of, token_section_set} = await page_modules();
    const named = token_sections.flatMap(v => v.rights);
    assert.deepStrictEqual(named.slice().sort(), control_route_right.RIGHTS.slice().sort(), 'every right serviceman has, each in one section');
    assert.strictEqual(new Set(named).size, named.length);
    assert.deepStrictEqual(token_sections.map(v => [v.label, v.levels.map(vv => vv.label).join(' ')]), [['Machines', 'None Read'], ['Files', 'None Read Write'], ['Terminals', 'None Fenced Write'], ['Apps', 'None Read Create Write'], ['Forwards', 'None Read Write']]);
    for (const section of token_sections) {
        assert.deepStrictEqual(section.levels.flatMap(v => v.rights).filter(v => (section.rights.includes(v) === false)), [], section.label);
        for (const right of section.levels.filter(v => (v.value === 'read')).flatMap(v => v.rights)) {
            assert.ok(['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities', 'files_read', 'apps_read', 'forwards_read'].includes(right), `${section.label} reads with ${right}, which writes`);
        }
    }
    const [machines, files, terminals, apps, forwards] = token_sections;
    assert.deepStrictEqual([files.under, apps.under, forwards.under], [{files_read: ['files']}, {apps_read: ['apps', 'app_folders']}, {forwards_read: ['forwards']}]);
    assert.deepStrictEqual([control_route_right('GET', '/api/v1/remotes/vps1/fs').under, control_route_right('GET', '/api/v1/apps').under, control_route_right('GET', '/api/v1/forwards').under], ['files', ['apps', 'app_folders'], 'forwards'], 'as serviceman holds them');

    // A token made before is where its rights put it: null for a part of a level
    function levels_of(rights) {
        return token_sections.map(v => token_level_of(v, token_kept({rights})));
    }
    assert.deepStrictEqual(levels_of(['status', 'metrics', 'files', 'forwards']), [null, 'write', 'none', 'none', 'write']);
    assert.deepStrictEqual(levels_of(machines.levels[1].rights.concat(['files_read', 'apps_read', 'forwards_read'])), ['read', 'read', 'none', 'read', 'read']);
    assert.strictEqual(token_level_of(files, token_kept({rights: ['files_read', 'files']})), 'write', 'a read alone ticked beside its wider right is that right');
    assert.deepStrictEqual([['terminals'], ['terminals_fenced'], ['terminals_fenced', 'terminals']].map(v => token_level_of(terminals, token_kept({rights: v}))), ['write', 'fenced', 'write']);
    const cases = [
        ['create', ['apps', 'app_folders'], {apps_own: true}],
        ['create', ['apps_read', 'app_folders', 'apps'], {apps_own: true}],
        ['write', ['apps', 'app_folders', 'versions'], {}],
        [null, ['apps'], {apps_own: true}],
        [null, ['app_folders'], {apps_own: true}],
        [null, ['apps', 'app_folders'], {}],
        [null, ['apps', 'app_folders', 'versions'], {apps_own: true}],
        [null, ['apps', 'app_folders', 'versions'], {services: ['shop']}],
        [null, ['versions'], {}],
    ];
    for (const [level, rights, more] of cases) {
        assert.strictEqual(token_level_of(apps, token_kept(Object.assign({rights}, more))), level, `${rights} ${JSON.stringify(more)}`);
    }

    // Set, a section takes what its level gives, the others stay, and the order is the sections'
    assert.deepStrictEqual(token_section_set(['status', 'files'], files, 'read'), ['status', 'files_read']);
    assert.deepStrictEqual(token_section_set(['forwards', 'versions', 'status'], apps, 'create'), ['status', 'apps', 'app_folders', 'forwards']);
    assert.deepStrictEqual(token_section_set(['apps'], apps, 'write'), ['apps', 'app_folders', 'versions']);
    assert.deepStrictEqual(token_section_set(['status', 'apps', 'versions'], apps, 'none'), ['status']);
    assert.deepStrictEqual(token_section_set(['status'], machines, 'read'), machines.levels[1].rights);
    assert.throws(() => token_section_set([], terminals, 'read'), /Terminals cannot be set to read/);
});

// "Apps", "Apps on its machines" and "New versions" could not be told apart, nor what "fine" was
test('each level says in a sentence what whoever holds the token may then do, and a part of one says it in words of its own', async function () {
    const {token_sections, token_section_said} = await page_modules();
    function said(value, more) {
        return text_of(token_section_said(token_sections.find(v => (v.value === value)), token_kept(Object.assign({apps: null}, more))));
    }
    const levels = [
        ['machines', 'It sees nothing of what runs on them.', 'It sees what runs on them.'],
        ['files', 'It sees no files.', 'It reads files in ~/notes and /srv/data.', 'It reads and changes files in ~/notes and /srv/data.'],
        ['terminals', 'It opens no terminal.', 'It opens a terminal that sees ~/notes, /srv/data and the machine\'s programs, nothing else, and has no network.', 'It opens a terminal there, and can do anything in it.'],
        ['apps', 'It sees no apps. With Create it puts up its own, with Write it changes yours too.', 'It sees the apps and their addresses.', 'It puts up its own apps, updates and removes them. Yours it cannot touch.', 'It puts apps up, and updates and removes any app, yours too.'],
        ['forwards', 'It opens no way from one machine to another.', 'It sees the ways from one machine to a program on another.', 'It opens a way from one machine to a program on another.'],
    ];
    for (const [value, ...sentences] of levels) {
        const {levels: given} = token_sections.find(v => (v.value === value));
        assert.deepStrictEqual(given.map(v => said(value, {rights: v.rights, apps_own: (v.apps_own === true), folders: ['~/notes', '/srv/data']})), sentences);
    }
    assert.strictEqual(said('files', {rights: ['files'], folders: []}), 'It reads and changes files in the folders you name.');
    assert.strictEqual(said('terminals', {rights: ['terminals_fenced'], folders: [], fence_with: ['internet']}), 'It opens a terminal that sees the folders you name, the machine\'s programs and the internet, nothing else.');
    assert.strictEqual(said('terminals', {rights: ['terminals_fenced'], folders: ['~/notes'], fence_with: ['ai-box']}), 'It opens a terminal that sees ~/notes and the machine\'s programs, nothing else, and has no network. ai-box opens boxes from there on those folders alone, with the internet.');
    assert.strictEqual(said('machines', {rights: ['status', 'metrics', 'processes']}), 'It sees only their status, charts and processes.');

    // A part of a level of the apps: a token made before has one, or one made with the rights one by one
    const parts = [
        ['It puts up its own pages and updates them. It runs nothing on a machine.', {rights: ['apps'], apps_own: true}],
        ['It puts up pages and updates any of them, yours too. It runs nothing on a machine.', {rights: ['apps']}],
        ['It puts up its own apps on a machine, updates and removes them. Yours it cannot touch.', {rights: ['app_folders'], apps_own: true}],
        ['It puts up apps on a machine, and updates and removes any that run in a container there, yours too.', {rights: ['app_folders']}],
        ['It puts apps up, and updates and removes any, yours too, but those that run outside a container.', {rights: ['apps', 'app_folders']}],
        ['New versions of shop and wiki.', {rights: ['versions'], services: ['shop', 'wiki']}],
        ['New versions of every app that runs on a machine.', {rights: ['versions']}],
        ['It sees the apps and their addresses. New versions of shop.', {rights: ['apps_read', 'versions'], services: ['shop']}],
        ['It puts up its own apps, updates and removes them. Yours it cannot touch. It has made none yet. New versions of shop.', {rights: ['apps', 'app_folders', 'versions'], apps_own: true, apps: [], services: ['shop']}],
    ];
    for (const [sentence, more] of parts) {
        assert.strictEqual(said('apps', more), sentence);
    }

    // The apps it made are named, once it is there to make any
    assert.strictEqual(said('apps', {rights: ['apps', 'app_folders'], apps_own: true, apps: ['notes', 'board']}), 'It puts up its own apps, updates and removes them. Yours it cannot touch. It has made notes and board.');
    assert.strictEqual(said('apps', {rights: ['apps', 'app_folders', 'versions'], apps: ['notes']}), 'It puts apps up, and updates and removes any app, yours too.', 'kept to none, which it made says nothing');
});

test('a token\'s row in the list says each section it has rights in in a few words, with the names it is kept to', async function () {
    const {token_sections_said} = await page_modules();
    function brief(more) {
        return token_sections_said(token_kept(more)).map(v => text_of(v.brief));
    }
    assert.deepStrictEqual(brief({rights: ['files_read', 'status'], folders: ['~/notes', '/srv/data']}), ['machines: status', 'files read in ~/notes, /srv/data']);
    assert.deepStrictEqual(brief({rights: ['terminals', 'forwards_read', 'apps_read']}), ['terminals write', 'apps read', 'forwards read']);
    assert.deepStrictEqual([[], ['internet'], ['ai-box'], ['internet', 'ai-box']].map(v => brief({rights: ['terminals_fenced'], folders: ['~/notes', '/srv/data'], fence_with: v})), [
        ['terminals fenced in ~/notes, /srv/data'],
        ['terminals fenced in ~/notes, /srv/data, with the internet'],
        ['terminals fenced in ~/notes, /srv/data, with ai-box'],
        ['terminals fenced in ~/notes, /srv/data, with the internet and ai-box'],
    ]);
    const apps = [
        ['apps create', {rights: ['apps', 'app_folders'], apps_own: true, apps: null}],
        ['apps create, none made yet', {rights: ['apps', 'app_folders'], apps_own: true}],
        ['apps create: notes, board', {rights: ['apps', 'app_folders'], apps_own: true, apps: ['notes', 'board']}],
        ['apps write', {rights: ['apps', 'app_folders', 'versions'], apps: ['notes']}],
        ['its own pages: notes', {rights: ['apps'], apps_own: true, apps: ['notes']}],
        ['pages', {rights: ['apps']}],
        ['its own apps on a machine, none made yet', {rights: ['app_folders'], apps_own: true}],
        ['apps on a machine', {rights: ['app_folders']}],
        ['apps, none outside a container', {rights: ['apps', 'app_folders']}],
        ['apps: new versions of shop, wiki', {rights: ['versions'], services: ['shop', 'wiki']}],
        ['apps: new versions of every one', {rights: ['versions']}],
        ['apps read, new versions of shop', {rights: ['apps_read', 'versions'], services: ['shop']}],
    ];
    for (const [words, more] of apps) {
        assert.deepStrictEqual(brief(more), [words]);
    }
});

test('the form\'s All: read only sets each section to read and Terminals to none; a right of its own makes a section a part of a level', async function () {
    const {token_form, token_rights} = await page_modules();
    const form = component_drive(token_form, {});
    form.rights_chosen = ['terminals', 'files', 'apps', 'app_folders', 'versions'];
    form.click_all_read_only();
    assert.deepStrictEqual(form.rights_chosen, ['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities', 'files_read', 'apps_read', 'forwards_read']);
    assert.deepStrictEqual(form.sections.map(v => form.level_of(v)), ['read', 'read', 'none', 'read', 'read']);

    // One by one: a tick more or less, and the read a wider right holds ticked by it
    const [machines, files] = form.sections;
    const ticks = component_drive(token_rights, {rights: ['files', 'status'], apps_own: true, services: [], services_every: false, services_chosen: [], open: true});
    assert.deepStrictEqual([ticks.is_held(files, 'files_read'), ticks.is_under(files, 'files_read', ticks.rights), ticks.holder_of(files, 'files_read')], [true, true, 'files']);
    ticks.change_right('status');
    ticks.change_right('metrics');
    assert.deepStrictEqual(ticks.emitted, [['update:rights', ['files']], ['update:rights', ['files', 'status', 'metrics']]]);
    form.rights_chosen = form.rights_chosen.filter(v => (v !== 'packages'));
    assert.strictEqual(form.level_of(machines), null);
    form.rights_chosen = form.rights_chosen.concat(['packages']);
    assert.strictEqual(form.level_of(machines), 'read', 'ticked again, it is read again');
    assert.deepStrictEqual(form.sections.flatMap(v => v.rights).filter(v => (ticks.said_of(v) === '')), [], 'every right is said in words');
});

// An app it makes runs on a machine: with none ticked, every call of the token would be refused
test('one press, Create, gives an agent apps of its own, which want a machine; Write gives it every app', async function () {
    const {token_form} = await page_modules();
    const form = component_drive(token_form, {remotes: ['vps1', 'vps2'], services: ['shop']});
    form.label = 'an agent';
    press(form, 'Apps', 'Create');
    assert.deepStrictEqual([form.rights_chosen, form.form_item.apps_own], [['apps', 'app_folders'], true]);
    const wanting = 'Its apps want a machine to run on: tick one, or every machine.';
    const oks = ['rights', 'where', 'check'].map(function (key) {
        form.step = form.steps.findIndex(v => (v.key === key));
        return form.step_ok;
    });
    assert.deepStrictEqual(oks, [{ok: true, why: ''}, {ok: false, why: wanting}, {ok: false, why: wanting}]);
    await form.create_click();
    assert.strictEqual(form.steps[form.step].key, 'where', 'Make leads to what it wants');
    form.remotes_chosen = ['vps1'];
    assert.deepStrictEqual([form.ready, form.rights_text], [true, 'apps create']);
    form.remotes_chosen = [];
    form.every = true;
    assert.strictEqual(form.ready, true);
    form.every = false;
    form.rights_chosen = ['apps'];
    assert.strictEqual(form.ready, true, 'a page is served by serviceman, on no machine');

    press(form, 'Apps', 'Write');
    assert.deepStrictEqual([form.form_item.rights, form.form_item.apps_own, form.form_item.services], [['apps', 'app_folders', 'versions'], false, []]);
    press(form, 'Apps', 'Read');
    assert.deepStrictEqual([form.form_item.rights, form.apps_own, form.services_every], [['apps_read'], true, false], 'an apps right ticked by itself from here on starts kept');
});

// What the form of a new token says of it is one text, wherever it says it: under a section, beside the
// questions and in the last step. A level a section does not have is not there, not even pale
test('the form draws a section\'s levels and its sentence, the same beside Make, and the rights one by one closed at its end', async function () {
    const {token_form, token_lines} = await page_modules();
    const answers = {label: 'the deploys', remotes_chosen: ['vps1'], rights_chosen: ['status', 'files', 'terminals', 'apps'], folders: '~/notes', apps_own: true};
    const html = await drawn(begun(token_form, Object.assign({mode: 'page'}, answers)), {});
    assert.deepStrictEqual(levels_drawn(html), [
        ['Machines', 'None Read'], ['Files', 'None Read Write*'], ['Terminals', 'None Fenced Write*'], ['Apps', 'None Read Create Write'], ['Forwards', 'None* Read Write'],
    ], 'a part of a level presses none');
    const lines = await drawn(token_lines, {token: token_kept({rights: answers.rights_chosen, folders: ['~/notes'], apps_own: true, apps: null})});
    assert.ok(html.includes(lines), 'beside Make');
    assert.strictEqual(text_drawn(lines), 'Machines It sees only their status. Files It reads and changes files in ~/notes. Terminals It opens a terminal there, and can do anything in it. Apps It puts up its own pages and updates them. It runs nothing on a machine.');
    for (const sentence of ['It sees only their status.', 'It puts up its own pages and updates them. It runs nothing on a machine.', 'It opens no way from one machine to another.']) {
        assert.ok(html.includes(sentence), sentence);
    }
    assert.match(html, /title="It puts up its own apps, updates and removes them\. Yours it cannot touch\."[^>]*>Create</, 'a level says what it gives before it is pressed');
    assert.match(html, /<details class="card tk-rights">.*For a script: the rights one by one.*<\/details>/s);
    assert.ok(html.indexOf('For a script: the rights one by one') > html.indexOf('every machine'), 'at the end of the page');
    assert.doesNotMatch(html, /only the apps it makes|\bfine\b|Remotes|its machines/);
});

// The token's own page has the same levels, and says of a choice that is none of them what it holds
test('a token\'s page has the level of each section pressed, or Some and what it holds, and says under the mouse what a level gives', async function () {
    const {token_form} = await page_modules();
    const html = await drawn(token_form, {token: token_kept({rights: ['status', 'files', 'terminals', 'apps'], folders: ['~/notes', '~/wiki'], apps_own: true, apps: ['board', 'the wiki']})});
    assert.deepStrictEqual(levels_drawn(html), [
        ['Machines', 'None Read Some*'], ['Files', 'None Read Write*'], ['Terminals', 'None Fenced Write*'], ['Apps', 'None Read Create Write Some*'], ['Forwards', 'None* Read Write'],
    ]);
    assert.deepStrictEqual([...html.matchAll(/tk-some">([^<]*)</g)].map(v => v[1]), ['status', 'its own pages']);
    for (const [level, sentence] of [['Create', 'It puts up its own apps, updates and removes them. Yours it cannot touch.'], ['None', 'It opens no way from one machine to another.']]) {
        assert.ok(new RegExp(`title="${sentence.replaceAll('.', '\\.')}"[^>]*>${level}<`).test(html), sentence);
    }
    assert.deepStrictEqual([...html.matchAll(/aria-label="A folder"/g)].length, 2);
    assert.deepStrictEqual([...html.matchAll(/value="(~[^"]*)"/g)].map(v => v[1]), ['~/notes', '~/wiki'], 'a field a folder');
    assert.deepStrictEqual([...html.matchAll(/<a href="([^"]*)">([^<]*)</g)].map(v => [v[1], v[2]]), [['/services/board', 'board'], ['/services/the%20wiki', 'the wiki']], 'the apps it made lead to their pages');
    assert.match(html, /<details class="card tk-rights">.*For a script: the rights one by one.*<\/details>/s);
    assert.ok(html.indexOf('For a script: the rights one by one') > html.indexOf('What it may do with Forwards'), 'after the sections');
    assert.doesNotMatch(html, /svc-set-bar|only the apps it makes|Remotes/, 'nothing is changed yet');
});

// None ticked was every app folder: a token meant for one app was a key to all of them
test('new versions ticked one by one want an app folder ticked, or every one ticked as such, and are said by name', async function () {
    const {token_form, token_rights} = await page_modules();
    const form = component_drive(token_form, {services: ['shop', 'wiki']});
    form.label = 'the deploys of shop';
    form.rights_chosen = ['versions'];
    assert.deepStrictEqual([form.ready, form.not_ready_said], [false, 'Its new versions want an app folder: tick one under the rights one by one, or every one.']);
    assert.strictEqual(form.check_rows.find(v => v.key === 'rights').text, '', 'none ticked is none');

    form.services_chosen = ['shop'];
    assert.deepStrictEqual([form.ready, form.check_rows.find(v => v.key === 'rights').text, form.form_item.services], [true, 'apps: new versions of shop', ['shop']]);
    form.services_every = true;
    assert.deepStrictEqual([form.ready, form.check_rows.find(v => v.key === 'rights').text, form.form_item.services], [true, 'apps: new versions of every one', []]);

    // Drawn, a tick each under the right, and the keep under the two that make apps
    const ticks = {rights: ['versions', 'apps'], apps_own: true, services: ['shop', 'wiki'], services_every: false, services_chosen: ['wiki'], open: true};
    const html = await drawn(token_rights, ticks);
    assert.match(html, /<input type="checkbox" checked[^>]*> <span><b>only the apps it makes<\/b>/);
    assert.deepStrictEqual([...html.matchAll(/<input type="checkbox"( checked)?[^>]*> (shop|wiki)</g)].map(v => [v[2], (v[1] !== undefined)]), [['shop', false], ['wiki', true]]);
    assert.strictEqual((await drawn(token_rights, Object.assign({}, ticks, {rights: ['status']}))).includes('only the apps it makes'), false);

    // Changed: one for every app folder says so, and an app that is gone is ticked no more
    const every = component_drive(token_form, {remotes: ['vps1'], services: ['shop'], token: token_kept({services: []})});
    assert.deepStrictEqual([every.services_every, every.ready, every.form_item.services, every.rights_open], [true, true, [], false]);
    const gone = component_drive(token_form, {remotes: ['vps1'], services: ['shop'], token: token_kept({services: ['blog']})});
    assert.deepStrictEqual([gone.services_every, gone.ready, gone.rights_open], [false, false, true], 'its app gone, it is not for every one, and what it wants stands open');
    const both = component_drive(token_form, {remotes: ['vps1'], services: ['shop'], token: token_kept({services: ['blog', 'shop']})});
    assert.deepStrictEqual([both.ready, both.form_item.services, both.rights_open], [true, ['shop'], false]);
    const without = component_drive(token_form, {remotes: ['vps1'], services: ['shop'], token: token_kept({rights: ['status'], services: []})});
    assert.strictEqual(without.services_every, false, 'one with no such right has none ticked');
});

// A token given less than a level, or more, on another page or by a script: Save with its label changed took nothing from it
test('a token with a part of a level keeps what it has until a level is pressed', async function () {
    const {token_form} = await page_modules();
    for (const over of [{rights: ['status', 'apps'], apps_own: true}, {rights: ['versions'], services: ['shop']}, {rights: ['apps', 'app_folders']}, {rights: ['apps', 'app_folders', 'versions'], apps_own: true, services: ['shop']}]) {
        const token = token_kept(over);
        const form = component_drive(token_form, {services: ['shop', 'wiki'], remotes: ['vps1'], token});
        form.label = 'another label';
        assert.strictEqual(form.level_of(form.sections.find(v => (v.value === 'apps'))), null, JSON.stringify(over));
        assert.deepStrictEqual(form.form_item, {label: 'another label', remotes: token.remotes, rights: token.rights, folders: token.folders, fence_with: token.fence_with, services: token.services, apps_own: (token.apps_own || (token.rights.includes('apps') === false)), apps: token.apps});
        press(form, 'Apps', 'Create');
        assert.deepStrictEqual([form.form_item.rights.filter(v => (v !== 'status')), form.form_item.apps_own, form.form_item.services], [['apps', 'app_folders'], true, []]);
    }
});

// Save did nothing and said nothing: a token changed is on one page, and was checked as a step
test('a token changed says at each field what it still wants once Save is pressed, and marks it', async function () {
    const {token_form} = await page_modules();
    const versions_want = 'Its new versions want an app folder: tick one under the rights one by one, or every one.';
    async function said_of(more, tried) {
        const html = await drawn(begun(token_form, {tried}), {services: ['shop'], services_on: {shop: 'vps1'}, token: token_kept(more)});
        return [[...html.matchAll(/<p class="bad[^"]*">([^<]*)</g)].map(v => v[1]), [...html.matchAll(/<(\w+)[^>]* class="([^"]*)"/g)].filter(v => v[2].split(' ').includes('wrong')).map(v => v[1])];
    }
    assert.deepStrictEqual(await said_of({services: ['blog']}, false), [[], []], 'nothing before Save');
    assert.deepStrictEqual(await said_of({services: ['blog']}, true), [[versions_want], ['input']], 'its one app is gone');
    assert.deepStrictEqual(await said_of({services: ['shop']}, true), [[], []]);
    assert.deepStrictEqual(await said_of({rights: ['files']}, true), [['Its files want a folder.'], ['input']]);
    assert.deepStrictEqual(await said_of({rights: ['terminals_fenced']}, true), [['Its terminals want a folder.'], ['input']]);
    assert.deepStrictEqual(await said_of({rights: []}, true), [['It may do nothing yet: press a level in a section.'], ['span']]);
    assert.deepStrictEqual(await said_of({rights: ['app_folders'], remotes: []}, true), [['Its apps want a machine to run on: tick one, or every machine.'], ['div']]);
    assert.deepStrictEqual(await said_of({label: '', rights: ['terminals_fenced'], folders: ['~/notes', '/home']}, true), [['A fence around a whole home keeps nothing apart: name folders in it.', 'It wants a label first.'], ['input', 'input']], 'the folder that is a home, and not the other');
});

// A new version goes to the machine its app is on, which the token has to see as well
test('a machine not ticked that an app folder ticked is on is said, for its new versions would be refused', async function (t) {
    const token_form = (await import('../src/main/public/token_form.js')).default;
    const form = component_drive(token_form, {remotes: ['laptop', 'vps1', 'vps2'], services: ['shop', 'wiki', 'blog'], services_on: {shop: 'vps1', wiki: 'vps1', blog: 'laptop'}, token: token_kept({remotes: ['laptop'], services: ['shop', 'blog']})});
    assert.deepStrictEqual(form.machines_missing, ['vps1 is not ticked: new versions of shop, which is on it, would be refused.']);
    form.services_chosen = ['shop', 'wiki', 'blog'];
    assert.deepStrictEqual(form.machines_missing, ['vps1 is not ticked: new versions of shop and wiki, which are on it, would be refused.']);
    form.remotes_chosen = ['vps1', 'laptop'];
    assert.deepStrictEqual(form.machines_missing, []);
    form.remotes_chosen = [];
    form.every = true;
    assert.deepStrictEqual(form.machines_missing, []);
    form.every = false;
    form.services_every = true;
    assert.deepStrictEqual(form.machines_missing, [], 'every app folder of the machines ticked');
    form.services_every = false;
    form.rights_chosen = ['status'];
    assert.deepStrictEqual(form.machines_missing, []);

    // The machine of each comes with the tokens
    const running = await serviceman_start(t, {services: [{name: 'shop', type: 'shell', command: 'bin/run', cwd: '/srv/shop', remotes: ['vps1'], publish: {host: 'shop.localhost', port: 8080}}]});
    const listed = JSON.parse((await call(running, 'GET', '/api/v1/tokens', null, running.owner)).body);
    assert.deepStrictEqual([listed.services, listed.services_on], [['shop'], {shop: 'vps1'}]);
});

// What the Tokens page is made of, by the names of its files
async function page_modules()
{
    const names = ['token_form', 'token_level_of', 'token_lines', 'token_rights', 'token_section_said', 'token_section_set', 'token_sections', 'token_sections_said'];
    const loaded = await Promise.all(names.map(v => import(`../src/main/public/${v}.js`)));
    return Object.fromEntries(names.map((v, i) => [v, loaded[i].default]));
}

// A level pressed on the form, by the words on the page
function press(form, section_label, level_label)
{
    const section = form.sections.find(v => (v.label === section_label));
    form.click_level(section, section.levels.find(v => (v.label === level_label)));
}

// The form with some of its answers given
function begun(component, answers)
{
    function data() {
        return Object.assign(component.data.call(this), answers);
    }
    return Object.assign({}, component, {data});
}

// The levels of each section as they are drawn, the one pressed with a star: [['Files', 'None Read* Write']]
function levels_drawn(html)
{
    return [...html.matchAll(/aria-label="What it may do with (\w+)">(.*?)<\/span>/g)].map(function ([, section, buttons]) {
        return [section, [...buttons.matchAll(/<button([^>]*)>(\w+)</g)].map(v => `${v[2]}${/aria-(?:pressed|checked)="true"/.test(v[1]) ? '*' : ''}${/ disabled/.test(v[1]) ? '!' : ''}`).join(' ')];
    });
}

function drawn(component, props)
{
    return renderToString(createSSRApp(component, Object.assign((component.props.remotes === undefined) ? {} : {remotes: ['vps1'], services: [], services_on: {}}, props)));
}

function text_drawn(html)
{
    return html.replace(/<!--.*?-->/g, '').replace(/<\/span><span>/g, ' ').replace(/<[^>]*>/g, '');
}

// Words with names among them, as they read
function text_of(parts)
{
    return parts.map(v => (v.name === undefined) ? v : v.name).join('');
}

// A token as the Tokens page has it, its rights on versions alone
function token_kept(over)
{
    return Object.assign({id: 't1', label: 'the deploys', remotes: ['vps1'], rights: ['versions'], folders: [], fence_with: [], services: [], apps_own: false, apps: []}, over);
}

// serviceman from a config file in a folder of its own, with three machines; stopped when the test ends
async function serviceman_start(t, config)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-read-rights-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const config_path = path.join(dir, 'serviceman.json');
    fs.writeFileSync(config_path, JSON.stringify(Object.assign({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'laptop', token: TOKEN_LAPTOP}, {name: 'vps1', token: TOKEN_VPS1}, {name: 'vps2', token: TOKEN_VPS2}],
        services: [],
    }, config), null, 4));
    const app = app_from_config(await profile_from_db(config_path));
    app.state_dir = path.join(dir, 'data');
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
    });
    return {app, config_path, control: servers.control.address().port, owner: fetch_host.OWNER_TOKEN};
}

async function token_make(running, body)
{
    const answer = await call(running, 'POST', '/api/v1/tokens', body, running.owner);
    assert.strictEqual(answer.status, 200, answer.body);
    return JSON.parse(answer.body);
}

function call(running, method, asked, body, token)
{
    return fetch_host({port: running.control, method, path: asked, token, body: (body === null) ? undefined : JSON.stringify(body)});
}

// An app of one page, sent with the token given
function app_put(running, name, token)
{
    const body = zip_bytes([{name: 'index.html', bytes: Buffer.from(`<title>${name}</title>`)}]);
    return fetch_host({port: running.control, method: 'PUT', path: `/api/v1/apps/${name}`, body, token});
}

function config_kept(running)
{
    return JSON.parse(fs.readFileSync(running.config_path, 'utf8'));
}
