const app_env_read = require('../src/main/src/helpers/app_env_read');
const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const {app_files} = app_folder_rig;
const SECRET = 'perm:never-said-back';

test('variables that are wrong are refused by either call, before anything is touched, in words that name the variable and never its value', async function (t) {
    const rig = await app_folder_rig(t);
    assert.strictEqual((await rig.put('notes', app_files('Notes'), {}, undefined, {APP_URL: 'https://example.com'})).status, 201);
    const running = rig.containers();
    const cases = [
        [{'APP-URL': SECRET}, '"APP-URL" is no name for a variable: letters, digits and _, and no digit first'],
        [{'1URL': SECRET}, '"1URL" is no name for a variable: letters, digits and _, and no digit first'],
        [{'': SECRET}, '"" is no name for a variable: letters, digits and _, and no digit first'],
        [{'APP_URL\nX': SECRET}, '"APP_URL\\nX" is no name for a variable: letters, digits and _, and no digit first'],
        [{'АРР': SECRET}, '"АРР" is no name for a variable: letters, digits and _, and no digit first'],
        [{APP_URL: SECRET, PORT: '80'}, 'PORT is not the app\'s to be given: serviceman or its image sets it'],
        [{HOME: null}, 'HOME is not the app\'s to be given: serviceman or its image sets it'],
        [{PATH: SECRET}, 'PATH is not the app\'s to be given: serviceman or its image sets it'],
        [{APP_URL: 8080}, 'APP_URL: a value is a text, or null to take the variable away'],
        [{APP_URL: [SECRET]}, 'APP_URL: a value is a text, or null to take the variable away'],
        [{APP_KEY: `${SECRET}\nsecond line`}, 'APP_KEY: a value is one line, and this one has a line break or a zero byte in it'],
        [{APP_KEY: `${SECRET}\u0000`}, 'APP_KEY: a value is one line, and this one has a line break or a zero byte in it'],
        [[SECRET], 'the variables are not a JSON object of names and values, like {"APP_URL": "https://example.com"}'],
        [SECRET, 'the variables are not a JSON object of names and values, like {"APP_URL": "https://example.com"}'],
    ];
    for (const [env, error] of cases) {
        const refused = {status: 400, body: {error, step: 'check', said: []}};
        assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', env), refused);
        assert.deepStrictEqual(await rig.put('notes', app_files('Next'), {}, undefined, env), refused);
        assert.deepStrictEqual(await rig.put('shop', app_files('Shop'), {}, undefined, env), refused);
    }
    const not_json = {status: 400, body: {error: 'the variables are not a JSON object of names and values, like {"APP_URL": "https://example.com"}', step: 'check', said: []}};
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', Buffer.from(`APP_URL=${SECRET}`)), not_json);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', Buffer.from([0x22, 0xff, 0x22])), not_json);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env'), not_json);
    const header = {'x-app-env': `{"APP_KEY": "${SECRET}"}`};
    const plain = await rig.call('PUT', rig.path_of('notes', {}), app_files('Next'), undefined, header);
    assert.deepStrictEqual([plain.status, plain.body.error], [400, 'X-App-Env is not base64: it is printf \'{"APP_URL": "https://example.com"}\' | base64 -w0']);

    // All an app keeps is 8 KB, whether it comes at once or a call at a time
    const big = {status: 413, body: {error: 'the variables of notes are above 8192 bytes: that is the most an app keeps', step: 'check', said: []}};
    const large = {APP_KEY: 'k'.repeat(8100)};
    assert.deepStrictEqual(await rig.put('notes', app_files('Next'), {}, undefined, Object.assign({MORE: 'k'.repeat(100)}, large)), big);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', Object.assign({MORE: 'k'.repeat(60)}, large)), big);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', {APP_KEY: 'k'.repeat(8200)}), {status: 413, body: {error: 'the body is above 8192 bytes', step: 'check', said: []}});

    assert.deepStrictEqual((await rig.call('GET', '/api/v1/apps/notes/env')), {status: 405, body: {error: 'the variables of an app are a PUT of {"APP_URL": "https://example.com"}, null to take one away'}});
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/shop/env', {APP_URL: SECRET}), {status: 404, body: {error: 'no app named shop', step: 'check', said: []}});
    assert.deepStrictEqual(rig.containers(), running, 'it was never stopped');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes']);
    assert.deepStrictEqual([Object.keys(rig.app.apps_making), rig.app.files_sending.size, fs.existsSync(rig.folder_of('shop'))], [[], 0, false]);
    assert.strictEqual(rig.app.log_lines.some(v => v.includes(SECRET)), false);
});

test('an app that cannot take its variables now says why: busy, its machine away, an older agent, a name a database fills, or no program at all', async function (t) {
    const rig = await app_folder_rig(t, {services: [
        {name: 'db', type: 'docker', remote: 'vps1', image: 'demo/db', publish: {host: 'db.localhost', port: 8080}},
        {name: 'away', type: 'shell', remote: 'vps2', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/away', publish: {host: 'away.localhost', port: 8080}},
        {name: 'keeper', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/keeper', folders: [{path: '/srv/files', env: 'FILES'}], publish: {host: 'keeper.localhost', port: 8080}},
    ]});
    assert.strictEqual((await rig.put('notes', app_files('Notes'))).status, 201);
    const asked = {APP_URL: SECRET};
    function refused(status, error) {
        return {status, body: {error, step: 'check', said: []}};
    }
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/db/env', asked), refused(409, 'db is no program: only one keeps variables'));
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/away/env', asked), refused(409, 'vps2 is offline'));
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/keeper/env', {FILES: '/etc'}), refused(400, 'FILES is filled by a database or a folder of keeper, on its Data tab'));
    const state = rig.app.service_by_name.notes.state;
    state.work = 'taking its new version';
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', asked), refused(409, 'notes is busy taking its new version: try again when it is done'));
    state.work = null;
    rig.app.files_sending.add('notes');
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', asked), refused(409, 'notes is taking a zip now: send them again when that is over'));
    rig.app.files_sending.delete('notes');

    // An agent from before them would run the app without them, and say nothing
    const resources = rig.app.remote_by_name.vps1.state.resources;
    resources.can = resources.can.filter(v => (v !== 'program_env_file'));
    const older = refused(409, 'vps1 has an agent from before the variables kept for an app: its page says how it updates');
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', asked), older);
    assert.deepStrictEqual(await rig.put('notes', app_files('Next'), {}, undefined, asked), older);
    assert.deepStrictEqual(await rig.put('shop', app_files('Shop'), {}, undefined, asked), older);
    assert.strictEqual((await rig.put('shop', app_files('Shop'))).status, 201, 'without variables it makes apps as before');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes']);
    assert.strictEqual(rig.app.log_lines.some(v => v.includes(SECRET)), false);
});

test('a token gives the apps it made their variables, and no other app; its history has the call, and no value', async function (t) {
    const rig = await app_folder_rig(t, {services: [
        {name: 'bare', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/bare', publish: {host: 'bare.localhost', port: 8080}},
    ]});
    const token = await rig.token_make('an agent');
    const other = await rig.token_make('another agent');
    const operator = await rig.token_make('an operator', {apps_own: false});
    const sender = await rig.token_make('a sender', {rights: ['apps', 'versions'], apps_own: false});
    assert.deepStrictEqual((await rig.put('notes', app_files('Notes'), {}, token, {APP_KEY: SECRET})).body.env, ['APP_KEY']);
    assert.strictEqual((await rig.put('owners', app_files('Of the owner'), {}, undefined, {OWNERS: SECRET})).status, 201);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', {APP_URL: 'https://example.com'}, token), {status: 200, body: {env: ['APP_KEY', 'APP_URL']}});
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/apps', undefined, token)).body.apps.map(v => [v.name, v.env]), [['notes', ['APP_KEY', 'APP_URL']]]);

    const asked = {APP_KEY: 'mine'};
    const cases = [
        ['owners', token, 403, 'the token "an agent" may not set the variables of owners: it has only the apps it made, notes'],
        ['notes', other, 403, 'the token "another agent" may not set the variables of notes: it has only the apps it made, and it has made none'],
        ['nothing', token, 404, 'no app named nothing'],
        ['bare', operator, 403, 'the token "an operator" may not set the variables of bare: it is no app folder run in an image'],
        ['notes', sender, 403, 'the token "a sender" may not set the variables of an app'],
    ];
    for (const [name, asker, status, error] of cases) {
        const answer = await rig.call('PUT', `/api/v1/apps/${name}/env`, asked, asker);
        assert.deepStrictEqual([answer.status, answer.body.error], [status, error]);
    }
    assert.strictEqual((await rig.put('owners', app_files('Mine'), {}, token, asked)).status, 403);
    assert.strictEqual((await rig.call('GET', '/api/v1/secrets', undefined, token)).status, 403);
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: 'notes', name: 'APP_KEY', value: 'x', env: true}, token)).status, 403);

    // One not kept to its own has those of the machines it sees
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/owners/env', {OWNERS: null}, operator), {status: 200, body: {env: []}});

    const id = rig.tokens_kept()[0].id;
    const uses = (await rig.call('GET', `/api/v1/tokens/${id}/uses`)).body;
    assert.ok(JSON.stringify(uses).includes('set the variables of the app'), JSON.stringify(uses).slice(0, 600));
    const kept = fs.readdirSync(path.join(rig.dir, 'data'), {recursive: true}).map(v => path.join(rig.dir, 'data', v)).filter(v => fs.statSync(v).isFile() && fs.readFileSync(v, 'utf8').includes(SECRET));
    assert.deepStrictEqual(kept.map(v => path.basename(v)), ['secrets.json']);
    assert.strictEqual(rig.app.log_lines.some(v => v.includes(SECRET)), false);
});

test('the variables of a call are read out of their JSON, and out of base64 as either alphabet writes it', function () {
    const env = {APP_URL: 'https://example.com/?a=1#b', EMPTY: '', OLD: null, _x9: ' spaces \t"quotes" \'and\' \\ $HOME `x` ünï ✓ '};
    const text = JSON.stringify(env);
    assert.deepStrictEqual(app_env_read(Buffer.from(text)), env);
    for (const encoding of ['base64', 'base64url']) {
        assert.deepStrictEqual(app_env_read.header(Buffer.from(text).toString(encoding)), env);
    }
    assert.deepStrictEqual([app_env_read.header(undefined), app_env_read.header('')], [{}, {}]);
});
