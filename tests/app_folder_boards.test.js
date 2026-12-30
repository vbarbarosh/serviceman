const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const http = require('http');
const path = require('path');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');

const {app_files, file} = app_folder_rig;

// An app that was there before, on the boards of each test
const CRM = {name: 'crm', type: 'files', publish: {host: 'crm.localhost'}};

test('an app sent beside another answers on the boards that have it with no other call; taken off by hand, it stays off at its next version', async function (t) {
    const port = await free_port();
    const rig = await app_folder_rig(t, {services: [CRM], boards: [{name: 'home', machines: ['vps2'], apps: ['crm'], port}]}, []);
    await rig.machine_start('vps1', {SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port())});
    await rig.machine_start('vps2', {SERVICEMAN_PEER_PORT: '0'});
    const token = await rig.token_make('an agent');

    // What a browser on vps2, which the token does not see, gets at a name of the board
    async function on_board(name) {
        const answer = await fetch_host({port, host: `${name}.localhost:${port}`, token: null});
        return (answer.status === 200) ? [200, answer.body] : [answer.status];
    }

    const beside = await rig.put('notes', app_files('Notes 1'), {beside: 'crm'}, token);
    assert.deepStrictEqual([beside.status, beside.body.boards], [201, ['home']], JSON.stringify(beside.body));
    assert.deepStrictEqual(await on_board('notes'), [200, 'Notes 1']);
    assert.match(rig.app.log_lines.findLast(v => v.includes('[app_folder_put]')), / service=notes made=true .* boards=\["home"\]$/);
    const alone = await rig.put('plain', app_files('Plain'), {}, token);
    assert.deepStrictEqual([alone.status, alone.body.boards], [201, []], JSON.stringify(alone.body));
    assert.deepStrictEqual(await on_board('plain'), [404]);
    assert.deepStrictEqual(rig.config_kept().boards, [{name: 'home', machines: ['vps2'], apps: ['crm', 'notes'], port}]);
    assert.strictEqual(rig.config_kept().services[1].beside, undefined, 'it is no setting of the app');

    // The list says it of each app, one of files too; a token of its own, and the boards stay the owner's
    async function listed(asker) {
        return (await rig.call('GET', '/api/v1/apps', undefined, asker)).body.apps.map(v => [v.name, v.boards]);
    }
    assert.deepStrictEqual(await listed(undefined), [['crm', ['home']], ['notes', ['home']], ['plain', []]]);
    assert.deepStrictEqual(await listed(token), [['notes', ['home']], ['plain', []]]);
    const boards = rig.config_kept().boards;
    assert.deepStrictEqual([(await rig.call('GET', '/api/v1/boards', undefined, token)).status, (await rig.call('PUT', '/api/v1/boards', {boards}, token)).status], [403, 403]);

    // The next version is on the boards the app is on, and changes none, whatever its address says
    const next = await rig.put('notes', app_files('Notes 2'), {}, token);
    assert.deepStrictEqual([next.status, next.body.boards, await on_board('notes')], [200, ['home'], [200, 'Notes 2']], JSON.stringify(next.body));
    assert.strictEqual((await rig.call('PUT', '/api/v1/boards', {boards: [Object.assign({}, boards[0], {apps: ['crm']})]})).status, 200);
    for (const name of ['notes', 'plain']) {
        const later = await rig.put(name, app_files('Later'), {beside: 'crm'}, token);
        assert.deepStrictEqual([later.status, later.body.boards], [200, []], JSON.stringify(later.body));
        assert.deepStrictEqual(await on_board(name), [404]);
    }
    assert.deepStrictEqual(rig.config_kept().boards[0].apps, ['crm']);
});

// On one machine a name under .localhost is one thing (config_from_json). A board where the app
// would be a second one stays as it is, whole, though it is so on one of its machines alone
test('an app goes on every board it can go on, and is made though its name is taken on one of them', async function (t) {
    const boards = [
        {name: 'home', machines: ['vps2'], apps: ['crm', 'my_app']},
        {name: 'work', machines: ['vps1', 'vps2'], apps: ['crm']},
        {name: 'draft', apps: ['crm']},
        {name: 'shop', machines: ['vps1'], apps: []},
        {name: 'empty'},
    ];
    const rig = await app_folder_rig(t, {services: [CRM, {name: 'my_app', type: 'files', publish: {host: 'mine.localhost'}}], boards});
    const cases = [
        ['notes', ['home', 'work', 'draft']],
        ['shop', ['home', 'draft']],
        ['my-app', ['draft']],
    ];
    for (const [name, on] of cases) {
        const made = await rig.put(name, app_files(name), {beside: 'crm'});
        assert.deepStrictEqual([made.status, made.body.boards], [201, on], JSON.stringify(made.body));
        assert.deepStrictEqual(await rig.page_of(name), [200, name]);
    }
    assert.deepStrictEqual(rig.config_kept().boards, [
        {name: 'home', machines: ['vps2'], apps: ['crm', 'my_app', 'notes', 'shop']},
        {name: 'work', machines: ['vps1', 'vps2'], apps: ['crm', 'notes']},
        {name: 'draft', apps: ['crm', 'notes', 'shop', 'my-app']},
        {name: 'shop', machines: ['vps1'], apps: []},
        {name: 'empty'},
    ]);
    assert.deepStrictEqual(rig.app.log_lines.filter(v => v.includes('[board_app_left]')).map(v => v.replace(/^.*\[board_app_left\] /, '')), [
        'service=shop board=work reason="boards[3]: on vps1, shop.localhost is the app shop and the board shop at once"',
        'service=my-app board=home reason="boards[0]: on vps2, my-app.localhost is the app my_app and the app my-app at once"',
        'service=my-app board=work reason="boards[1]: on vps2, my-app.localhost is the app my_app and the app my-app at once"',
    ]);

    // Beside nothing, beside what no board has, beside itself, beside two: the first is read
    const others = [['a', {beside: ''}, []], ['b', {beside: 'nobody'}, []], ['c', {beside: 'c'}, []], ['d', {beside: 'crm,notes'}, []], ['e', {beside: ' my_app '}, ['home']]];
    const before = rig.config_kept().boards;
    for (const [name, given, on] of others) {
        const made = await rig.put(name, app_files(name), given);
        assert.deepStrictEqual([made.status, made.body.boards], [201, on], `${name}: ${JSON.stringify(made.body)}`);
    }
    const twice = await rig.call('PUT', `${rig.path_of('f', {beside: 'nobody'})}&beside=crm`, zip_bytes(app_files('f')));
    assert.deepStrictEqual([twice.status, twice.body.boards], [201, []], JSON.stringify(twice.body));
    assert.deepStrictEqual(rig.config_kept().boards, [Object.assign({}, before[0], {apps: before[0].apps.concat(['e'])}), ...before.slice(1)]);
});

// The boards are read as the app is written, never before: what was done to them meanwhile holds,
// and of two apps written one after the other neither takes the other off
test('two apps on their way at once and a board changed meanwhile: all of it is there after', async function (t) {
    const rig = await app_folder_rig(t, {services: [CRM], boards: [{name: 'home', apps: ['crm']}]});
    const slow = [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\n')];
    const names = ['notes', 'wiki'];
    const sent = names.map(v => rig.put(v, app_files(v, slow), {beside: 'crm'}));
    await rig.until(() => names.every(v => fs.existsSync(path.join(rig.folder_of(v), 'begun'))), 'both are being configured');
    assert.deepStrictEqual(rig.config_kept().boards, [{name: 'home', apps: ['crm']}], 'on no board until it is started');
    const boards = [{name: 'home', apps: ['crm'], port: 4100}, {name: 'work', apps: ['crm']}];
    assert.strictEqual((await rig.call('PUT', '/api/v1/boards', {boards})).status, 200);
    for (const name of names) {
        fs.writeFileSync(path.join(rig.folder_of(name), 'go'), '');
    }
    assert.deepStrictEqual((await Promise.all(sent)).map(v => [v.status, v.body.boards]), [[201, ['home', 'work']], [201, ['home', 'work']]]);
    const kept = rig.config_kept().boards;
    assert.deepStrictEqual(kept.map(v => Object.assign({}, v, {apps: v.apps.slice().sort()})), boards.map(v => Object.assign({}, v, {apps: ['crm', 'notes', 'wiki']})));
    assert.deepStrictEqual(kept.map(v => v.apps[0]), ['crm', 'crm'], 'each goes last');

    // Removed, an app leaves the boards too
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes')).status, 200);
    assert.deepStrictEqual(rig.config_kept().boards.map(v => v.apps), [['crm', 'wiki'], ['crm', 'wiki']]);
});

test('an app that never starts leaves every board it is on by then, and what a person did to them meanwhile stays', async function (t) {
    const rig = await app_folder_rig(t, {services: [CRM], boards: [{name: 'home', apps: ['crm']}, {name: 'work', apps: ['crm']}]});
    const token = await rig.token_make('an agent');
    const ends = [file('bin/run', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\nexit 3\n')];

    // Boards as they were when it started, as a person left them meanwhile, and after
    const cases = [
        ['left alone', null, [{name: 'home', apps: ['crm']}, {name: 'work', apps: ['crm']}]],
        ['moved, and put on one more', [{name: 'home', apps: ['shop', 'crm'], port: 4100}, {name: 'work', apps: []}, {name: 'new', apps: ['shop']}], [{name: 'home', apps: ['crm'], port: 4100}, {name: 'work', apps: []}, {name: 'new', apps: []}]],
        ['taken off', [{name: 'home', apps: ['crm']}], [{name: 'home', apps: ['crm']}]],
    ];
    for (const [what, boards, after] of cases) {
        const before = rig.config_kept().boards;
        const sent = rig.put('shop', ends, {beside: 'crm'}, token);
        await rig.until(() => fs.existsSync(path.join(rig.folder_of('shop'), 'begun')), 'it is being started');
        assert.deepStrictEqual(rig.config_kept().boards, before.map(v => (v.apps.includes('crm') ? Object.assign({}, v, {apps: v.apps.concat(['shop'])}) : v)), what);
        if (boards !== null) {
            assert.strictEqual((await rig.call('PUT', '/api/v1/boards', {boards})).status, 200, what);
        }
        fs.writeFileSync(path.join(rig.folder_of('shop'), 'go'), '');
        const failed = await sent;
        assert.deepStrictEqual([failed.status, failed.body.step, failed.body.error.includes('left behind')], [502, 'start', false], `${what}: ${JSON.stringify(failed.body)}`);
        assert.deepStrictEqual([rig.config_kept().boards, rig.config_kept().services, rig.app.config.boards.map(v => v.apps)], [after, [CRM], after.map(v => v.apps)], what);
        assert.deepStrictEqual([rig.tokens_kept()[0].apps, fs.existsSync(rig.folder_of('shop')), Object.keys(rig.containers())], [[], false, []], what);
    }

    // Nor does one whose sender hung up as it was being configured, which never came as far
    const req = http.request({host: '127.0.0.1', port: rig.control, method: 'PUT', path: rig.path_of('shop', {beside: 'crm'}), agent: false, headers: {authorization: `Bearer ${token}`}});
    req.on('error', function () {
        // It is the one that hung up
    });
    req.end(zip_bytes(app_files('Shop', [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\n')])));
    await rig.until(() => fs.existsSync(path.join(rig.folder_of('shop'), 'begun')), 'it is being configured');
    req.destroy();
    await rig.until(() => (rig.app.control_token_live.size === 0), 'serviceman knows');
    fs.writeFileSync(path.join(rig.folder_of('shop'), 'go'), '');
    await rig.until(() => (rig.app.files_sending.size === 0), 'it is over');
    assert.deepStrictEqual([rig.config_kept().boards, rig.config_kept().services], [[{name: 'home', apps: ['crm']}], [CRM]]);
    assert.ok(rig.app.log_lines.some(v => /\[control_error\] service=shop step=start reason="the sender hung up before shop was started"/.test(v)));
});
