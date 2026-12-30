const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const {app_files, file} = app_folder_rig;

test('a token kept to the apps it makes makes, lists, starts, stops and removes its own on its machine, and no other', async function (t) {
    const rig = await app_folder_rig(t, {}, ['vps1', 'vps2']);
    assert.strictEqual((await rig.put('owners', app_files('Of the owner'))).status, 201);
    const token = await rig.token_make('an agent');
    const other = await rig.token_make('another agent');
    const made = await rig.put('notes', app_files('Notes 1'), {title: 'My notes'}, token);
    assert.strictEqual(made.status, 201, JSON.stringify(made.body));
    assert.strictEqual((await rig.put('board', app_files('Board'), {}, other)).status, 201);
    assert.deepStrictEqual(rig.tokens_kept().map(v => v.apps), [['notes'], ['board']]);
    assert.deepStrictEqual((await rig.put('notes', app_files('Notes 2'), {remote: ''}, token)).body.made, false);

    // Its list has what it made, how it stands and where; the owner's every one
    function listed(name, more) {
        return Object.assign({name, kind: 'folder', address: `http://${name}.localhost:${rig.port}/`, public: null, boards: [], remote: 'vps1', phase: 'running', image: 'node:26-alpine', tailnet: null, env: []}, more);
    }
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/apps', undefined, token)).body, {apps_own: true, apps: [listed('notes')]});
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/apps')).body, {apps_own: false, apps: ['owners', 'notes', 'board'].map(v => listed(v))});

    // Stopped, it says so, and a visit or Start brings it up again
    async function phase_after(act) {
        const answer = await rig.call('POST', `/api/v1/services/notes/${act}`, undefined, token);
        assert.strictEqual(answer.status, 202, JSON.stringify(answer.body));
        const wanted = (act === 'stop') ? 'stopped' : 'running';
        await rig.until(async () => (await rig.call('GET', '/api/v1/apps', undefined, token)).body.apps[0].phase === wanted, `it is ${wanted}`);
    }
    await phase_after('stop');
    assert.strictEqual(rig.containers()['serviceman-notes'].running, false);
    await phase_after('start');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes 2']);

    // Another's, the owner's or a token's: refused, whatever it asks, and left as it is
    const before = rig.containers();
    for (const [name, asker, made_said] of [['owners', token, 'notes'], ['board', token, 'notes'], ['notes', other, 'board']]) {
        const label = (asker === token) ? 'an agent' : 'another agent';
        const put = await rig.put(name, app_files('Not mine'), {}, asker);
        assert.deepStrictEqual(put, {status: 403, body: {error: `the token "${label}" may not send a new version of ${name}: it sends only the apps it made, ${made_said}`}}, 'at the door, as for a right it lacks');
        for (const [method, asked, act] of [['POST', `/api/v1/services/${name}/start`, 'start'], ['POST', `/api/v1/services/${name}/stop`, 'stop'], ['DELETE', `/api/v1/apps/${name}`, 'remove']]) {
            assert.deepStrictEqual(await rig.call(method, asked, undefined, asker), {status: 403, body: {error: `the token "${label}" may not ${act} ${name}: it has only the apps it made, ${made_said}`}});
        }
    }
    assert.deepStrictEqual([rig.containers(), rig.config_kept().services.map(v => v.name)], [before, ['owners', 'notes', 'board']]);
    assert.ok(rig.app.log_lines.some(v => v.includes('[control_token_refused]') && v.includes('token="another agent"') && v.includes('may not stop notes')), 'the log says whose and why');

    // Nor a machine it does not see, nor what else a service of its own can be asked
    assert.deepStrictEqual(await rig.put('far', app_files('Far'), {remote: 'vps2'}, token), {status: 403, body: {error: 'the token "an agent" may not see vps2', step: 'check', said: []}});
    for (const [method, asked] of [['POST', '/api/v1/services/notes/restart'], ['POST', '/api/v1/services/notes/update'], ['PUT', '/api/v1/services/notes'], ['DELETE', '/api/v1/services/notes'], ['GET', '/api/v1/apps/notes'], ['POST', '/api/v1/services/notes/move']]) {
        assert.deepStrictEqual(await rig.call(method, asked, undefined, token), {status: 403, body: {error: 'the token "an agent" has no right to this'}}, `${method} ${asked}`);
    }
    const files = await rig.call('PUT', '/api/v1/apps/page', Buffer.from('PK'), token);
    assert.deepStrictEqual([files.status, files.body.error], [403, 'the token "an agent" may not send an app of files']);

    // Removed, it is out of the config and off the token's list; its folder stays
    const removed = await rig.call('DELETE', '/api/v1/apps/notes', undefined, token);
    assert.deepStrictEqual([removed.status, removed.body.ok], [200, true], JSON.stringify(removed.body));
    assert.deepStrictEqual([rig.tokens_kept()[0].apps, (await rig.call('GET', '/api/v1/apps', undefined, token)).body.apps, fs.existsSync(path.join(rig.folder_of('notes'), 'bin', 'run'))], [[], [], true]);
    const again = await rig.put('notes', app_files('Notes 3'), {}, token);
    assert.deepStrictEqual([again.status, again.body.error], [409, `${rig.folder_of('notes')} on vps1 holds files already, left by an app that was there: give this one another name, or take them away first`]);
    assert.deepStrictEqual(await rig.call('DELETE', '/api/v1/apps/notes', undefined, token), {status: 404, body: {error: 'no app named notes'}});
});

test('a token not kept to its apps has every app folder run in an image on the machines it sees, and nothing else', async function (t) {
    const rig = await app_folder_rig(t, {services: [
        {name: 'db', type: 'docker', remote: 'vps1', image: 'demo/db', publish: {host: 'db.localhost', port: 8080}},
        {name: 'any', type: 'shell', remote: '#any', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/any', publish: {host: 'any.localhost', port: 8080}},
        {name: 'both', type: 'shell', remotes: ['vps1', 'vps2'], image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/both', publish: {host: 'both.localhost', port: 8080}},
        {name: 'chat', type: 'external', publish: {host: 'chat.localhost'}, socket: 'data/sockets/chat.sock'},
        {name: 'bare', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/bare', publish: {host: 'bare.localhost', port: 8080}},
    ]}, ['vps1', 'vps2']);
    assert.strictEqual((await rig.put('owners', app_files('Of the owner'))).status, 201);
    assert.strictEqual((await rig.put('far', app_files('Far'), {remote: 'vps2'})).status, 201);
    const token = await rig.token_make('an operator', {apps_own: false});
    async function names_of(asker) {
        return (await rig.call('GET', '/api/v1/apps', undefined, asker)).body.apps.map(v => v.name);
    }
    assert.deepStrictEqual(await names_of(token), ['owners'], 'neither one on a machine it does not see, nor one that may run there');
    assert.deepStrictEqual(await names_of(undefined), ['any', 'both', 'chat', 'owners', 'far']);

    assert.strictEqual((await rig.put('owners', app_files('Of the operator'), {}, token)).status, 200);
    assert.deepStrictEqual(await rig.page_of('owners'), [200, 'Of the operator']);
    for (const name of ['far', 'any', 'both']) {
        const put = await rig.put(name, app_files('x'), {remote: ''}, token);
        assert.deepStrictEqual([put.status, put.body.error], [403, `the token "an operator" may not send a new version of ${name}: it runs on a machine the token does not see`]);
        for (const [method, asked, act] of [['POST', `/api/v1/services/${name}/start`, 'start'], ['POST', `/api/v1/services/${name}/stop`, 'stop'], ['DELETE', `/api/v1/apps/${name}`, 'remove']]) {
            assert.deepStrictEqual(await rig.call(method, asked, undefined, token), {status: 403, body: {error: `the token "an operator" may not ${act} ${name}: it runs on a machine the token does not see`}});
        }
    }
    for (const name of ['db', 'chat', 'bare']) {
        assert.deepStrictEqual(await rig.call('POST', `/api/v1/services/${name}/start`, undefined, token), {status: 403, body: {error: `the token "an operator" may not start ${name}: it is no app folder run in an image`}});
        assert.strictEqual((await rig.call('DELETE', `/api/v1/apps/${name}`, undefined, token)).status, 403);
        assert.strictEqual((await rig.put(name, app_files('x'), {}, token)).status, 409);
    }
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/owners', undefined, token)).status, 200);

    // One of every machine sees them all, one that may run anywhere too
    const everywhere = await rig.token_make('an operator of every machine', {apps_own: false, remotes: ['*']});
    assert.deepStrictEqual(await names_of(everywhere), ['any', 'both', 'far']);

    // The two other rights may do nothing here: one lists the kinds it sends, and the read alone every kind, on the
    // machines it sees. It has where an app is and how it stands, not what it is made of
    const reader = await rig.token_make('a reader', {rights: ['apps_read'], apps_own: false, remotes: ['vps2']});
    const sender = await rig.token_make('a sender', {rights: ['apps'], apps_own: false, remotes: ['vps2']});
    assert.deepStrictEqual([await names_of(reader), await names_of(sender)], [['chat', 'far'], ['chat']]);
    async function far_listed(asker) {
        return (await rig.call('GET', '/api/v1/apps', undefined, asker)).body.apps.find(v => (v.name === 'far'));
    }
    const {image, env, ...where} = await far_listed(undefined);
    assert.deepStrictEqual([await far_listed(reader), [where.kind, where.remote, where.address], image, env], [where, ['folder', 'vps2', `http://far.localhost:${rig.port}/`], 'node:26-alpine', []]);
    for (const asker of [reader, sender]) {
        const label = (asker === reader) ? 'a reader' : 'a sender';
        const asked = [
            await rig.put('mine', app_files('x'), {}, asker),
            await rig.call('POST', '/api/v1/services/far/start', undefined, asker),
            await rig.call('DELETE', '/api/v1/apps/chat', undefined, asker),
        ];
        assert.deepStrictEqual(asked.map(v => [v.status, v.body.error]), ['make an app that runs on a machine', 'start or stop an app', 'remove an app'].map(v => [403, `the token "${label}" may not ${v}`]));
    }
    const nowhere = await rig.token_make('an agent of no machine', {remotes: []});
    assert.deepStrictEqual((await rig.put('mine', app_files('x'), {}, nowhere)).body.error, 'the token "an agent of no machine" may not see vps1');
});

test('a name whose secrets stayed when its service went is refused to a token, whose app would read them; the owner may use it again', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    assert.strictEqual((await rig.put('notes', app_files('Notes 1'))).status, 201);
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: 'notes', name: 'TOKEN', value: 'of the owner'})).status, 200);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes')).status, 200);
    fs.rmSync(rig.folder_of('notes'), {recursive: true});

    const refused = await rig.put('notes', app_files('Of the agent'), {}, token);
    assert.deepStrictEqual(refused, {status: 409, body: {error: 'notes has secrets here already, left by a service that was there: give this one another name, or take them away on the Secrets page first', step: 'check', said: []}});
    assert.deepStrictEqual([rig.config_kept().services, fs.existsSync(rig.folder_of('notes'))], [[], false]);

    // Added again by the owner it has them; taken away, the name is anybody's
    assert.strictEqual((await rig.put('notes', app_files('Notes 2'))).status, 201);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes')).status, 200);
    fs.rmSync(rig.folder_of('notes'), {recursive: true});
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: 'notes', name: 'TOKEN', value: ''})).status, 200);
    assert.strictEqual((await rig.put('notes', app_files('Of the agent'), {}, token)).status, 201);
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Of the agent']);
});

test('a token revoked while its app is made is cut, and nothing of the app is left', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const sent = rig.put('shop', app_files('x', [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\n')]), {}, token).then(v => v.status, e => e.code);
    await rig.until(() => fs.existsSync(path.join(rig.folder_of('shop'), 'begun')), 'it is being configured');
    assert.strictEqual((await rig.call('DELETE', `/api/v1/tokens/${rig.tokens_kept()[0].id}`)).status, 200);
    assert.strictEqual(await sent, 'ECONNRESET');
    fs.writeFileSync(path.join(rig.folder_of('shop'), 'go'), '');
    await rig.until(() => (rig.app.files_sending.size === 0), 'it is over');
    rig.nothing_left('shop');
});

test('the right of the app folders is what its routes need, and it lists the apps with the apps right', function () {
    const asked = [['PUT', '/api/v1/apps/notes/folder'], ['PUT', '/api/v1/apps/notes/env'], ['DELETE', '/api/v1/apps/notes'], ['POST', '/api/v1/services/notes/start'], ['POST', '/api/v1/services/notes/stop'], ['GET', '/api/v1/apps']];
    assert.deepStrictEqual(asked.map(v => control_route_right(...v)).map(v => [v.right, v.under]), [['app_folders', null], ['app_folders', null], ['app_folders', null], ['app_folders', null], ['app_folders', null], ['apps_read', ['apps', 'app_folders']]]);
    assert.deepStrictEqual([['POST', '/api/v1/apps/notes/folder'], ['GET', '/api/v1/apps/notes/folder'], ['GET', '/api/v1/apps/notes/env'], ['POST', '/api/v1/services/notes/restart'], ['DELETE', '/api/v1/services/notes']].map(v => control_route_right(...v)), [null, null, null, null, null]);
});
