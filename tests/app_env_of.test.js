const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const {app_files, file} = app_folder_rig;
const TOKEN = 'perm:dXNlcg==.a+b/c$HOME"\'#1';
const URL_1 = 'https://one.example.com/?a=1&b=2';
const URL_2 = 'https://two.example.com';
const URL_BAD = 'https://bad.example.com';
const NAMES = ['APP_URL', 'APP_TOKEN', 'APP_MODE'];

test('an app on a second remote has the variables of the first from bin/configure on, its header over them; no value is in an answer, an error or the log', async function (t) {
    const rig = await app_folder_rig(t, {}, ['vps1', 'vps2']);
    const token = await rig.token_make('an agent', {remotes: ['vps1', 'vps2']});
    const answers = [await rig.put('notes', env_files(NAMES), {}, token, {APP_URL: URL_1, APP_TOKEN: TOKEN, APP_MODE: 'night shift'})];
    const configured = file('bin/configure', '#!/bin/sh\nprintf %s "$APP_TOKEN" | md5sum > configured.txt\nprintf "asked with %s\\n" "$APP_TOKEN"\n', 0o755);
    const made = await rig.put('notes-2', env_files(NAMES, [configured]), {remote: 'vps2', env_of: 'notes'}, token, {APP_URL: URL_2, APP_MODE: null});
    assert.deepStrictEqual([made.status, made.body.made, made.body.remote, made.body.env, made.body.env_left], [201, true, 'vps2', ['APP_TOKEN', 'APP_URL'], []], JSON.stringify(made.body));
    assert.deepStrictEqual([await shown(rig, 'notes-2'), await shown(rig, 'notes')], [[URL_2, TOKEN, null], [URL_1, TOKEN, 'night shift']]);
    assert.strictEqual(fs.readFileSync(path.join(rig.dir, 'vps2', 'services', 'notes-2', 'configured.txt'), 'utf8').slice(0, 32), crypto.createHash('md5').update(TOKEN).digest('hex'));
    assert.deepStrictEqual([env_kept(rig)['notes-2'], rig.config_kept().services[1].env], [{APP_TOKEN: TOKEN, APP_URL: URL_2}, undefined]);

    // A new version lacks the one it was not given, and has that alone copied
    const next = await rig.put('notes-2', env_files(NAMES), {remote: '', env_of: 'notes'}, token);
    assert.deepStrictEqual([next.status, next.body.made, next.body.env, next.body.env_left], [200, false, ['APP_MODE', 'APP_TOKEN', 'APP_URL'], []], JSON.stringify(next.body));
    assert.deepStrictEqual(await shown(rig, 'notes-2'), [URL_2, TOKEN, 'night shift']);

    // Copies: what the first is given later is its own
    assert.strictEqual((await rig.call('PUT', '/api/v1/apps/notes/env', {APP_TOKEN: null}, token)).status, 200);
    assert.deepStrictEqual([await shown(rig, 'notes'), await shown(rig, 'notes-2')], [[URL_1, null, 'night shift'], [URL_2, TOKEN, 'night shift']]);

    // A call without env_of says nothing of it, and the list says that there is such a thing
    const plain = await rig.put('notes-2', env_files(NAMES), {remote: ''}, token);
    assert.deepStrictEqual([plain.status, Object.hasOwn(plain.body, 'env_left')], [200, false]);
    const listed = await rig.call('GET', '/api/v1/apps', undefined, token);
    assert.deepStrictEqual([listed.body.env_of, listed.body.apps.map(v => v.env)], [true, [['APP_MODE', 'APP_URL'], ['APP_MODE', 'APP_TOKEN', 'APP_URL']]]);
    assert.deepStrictEqual(lines_of(rig, 'app_folder_put').map(v => v.replace(/^.* boards=\[\] ?/, '')), ['', 'env_of=notes env_copied=["APP_TOKEN"]', 'env_of=notes env_copied=["APP_MODE"]', '']);
    values_nowhere(rig, [URL_1, URL_2, TOKEN, 'night shift'], answers.concat(made, next, plain, listed));
});

test('the call for its variables copies those it lacks with no new version; one that has them all runs on, and one that sleeps stays asleep', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    await rig.put('notes', env_files(NAMES), {}, token, {APP_URL: URL_1, APP_TOKEN: TOKEN});
    await rig.put('pad', env_files(NAMES), {}, token, {APP_URL: URL_2});
    const first = rig.containers()['serviceman-pad'].pid;
    const copied = await rig.call('PUT', '/api/v1/apps/pad/env?of=notes', {}, token);
    assert.deepStrictEqual(copied, {status: 200, body: {env: ['APP_TOKEN', 'APP_URL'], env_left: []}});
    assert.deepStrictEqual(await shown(rig, 'pad'), [URL_2, TOKEN, null]);
    const second = rig.containers()['serviceman-pad'].pid;
    assert.notStrictEqual(second, first);

    // Once more, and of itself: nothing in it is new
    for (const from of ['notes', 'pad']) {
        assert.deepStrictEqual(await rig.call('PUT', `/api/v1/apps/pad/env?of=${from}`, {}, token), copied);
    }
    assert.strictEqual(rig.containers()['serviceman-pad'].pid, second);
    assert.deepStrictEqual(lines_of(rig, 'app_env_put'), ['service=pad set=["APP_TOKEN"] taken=[] env_of=notes']);

    // What the body says goes over a copy
    await rig.call('POST', '/api/v1/services/pad/stop', undefined, token);
    await rig.until(() => (rig.containers()['serviceman-pad'].running === false), 'it is stopped');
    await rig.call('PUT', '/api/v1/apps/pad/env', {APP_URL: null, APP_TOKEN: null}, token);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/pad/env?of=notes', {APP_TOKEN: null, APP_MODE: 'day'}, token), {status: 200, body: {env: ['APP_MODE', 'APP_URL'], env_left: []}});
    assert.strictEqual(rig.containers()['serviceman-pad'].running, false);
    assert.deepStrictEqual(await shown(rig, 'pad'), [URL_1, null, 'day']);
    values_nowhere(rig, [URL_1, URL_2, TOKEN], [copied]);

    // Its history says whose they were
    const uses = (await rig.call('GET', `/api/v1/tokens/${rig.tokens_kept()[0].id}/uses`)).body;
    assert.ok(JSON.stringify(uses).includes('env of notes'), JSON.stringify(uses).slice(0, 600));
});

test('the variables of its config are copied as it runs with them; those its own remote fills, and those no call may give, stay and are named', async function (t) {
    const env = {APP_URL: URL_1, APP_TOKEN: 'of the config', APP_MODE: 7, PORT: '9090', PATH: '/opt/bin', APP_TEXT: 'two\nlines', FILES: 'overruled'};
    const rig = await app_folder_rig(t, {services: [
        {name: 'keeper', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/keeper', env, folders: [{path: '/srv/files', env: 'FILES'}], publish: {host: 'keeper.localhost', port: 8080}},
        {name: 'page', type: 'files', publish: {host: 'page.localhost'}},
    ]});
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: 'keeper', name: 'KEY', value: 'a secret of keeper'})).status, 200);

    // One given over the config's is the one it runs with
    assert.strictEqual((await rig.call('PUT', '/api/v1/apps/keeper/env', {APP_TOKEN: TOKEN})).status, 200);
    const made = await rig.put('notes', env_files(NAMES.concat('FILES', 'APP_TEXT')), {env_of: 'keeper'});
    assert.deepStrictEqual([made.status, made.body.env, made.body.env_left], [201, ['APP_MODE', 'APP_TOKEN', 'APP_URL'], ['APP_TEXT', 'FILES', 'PATH', 'PORT']], JSON.stringify(made.body));
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_1, TOKEN, '7', null, null]);
    assert.deepStrictEqual(rig.config_kept().services[2].env, undefined, 'kept apart from the config, where the other has them in it');
    assert.strictEqual(fs.readFileSync(path.join(rig.dir, 'data', 'secrets.json'), 'utf8').split('a secret of keeper').length, 2, 'the secret is the other\'s alone');
    assert.deepStrictEqual((await rig.call('PUT', '/api/v1/apps/notes/env?of=keeper', {APP_TEXT: 'one line'})).body, {env: ['APP_MODE', 'APP_TEXT', 'APP_TOKEN', 'APP_URL'], env_left: ['FILES', 'PATH', 'PORT']});

    // An app of files keeps none
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/page/env?of=keeper', {}), {status: 409, body: {error: 'No env: page is not a program', step: 'check', said: []}});
});

test('who may not send a new version of an app may not copy from it: each is refused before the zip is looked at, and nothing is touched', async function (t) {
    const rig = await app_folder_rig(t, {services: [
        {name: 'bare', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/bare', env: {BARE: 'kept in the config'}, publish: {host: 'bare.localhost', port: 8080}},
        {name: 'db', type: 'docker', remote: 'vps1', image: 'demo/db', env: {ROOT: 'kept in the config'}, publish: {host: 'db.localhost', port: 8080}},
        {name: 'far', type: 'shell', remote: 'vps2', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/far', env: {FAR: 'kept in the config'}, publish: {host: 'far.localhost', port: 8080}},
    ]});
    const token = await rig.token_make('an agent');
    const other = await rig.token_make('another agent');
    const operator = await rig.token_make('an operator', {apps_own: false});
    assert.strictEqual((await rig.put('owners', app_files('Of the owner'), {}, undefined, {APP_TOKEN: TOKEN})).status, 201);
    assert.strictEqual((await rig.put('notes', app_files('Notes'), {}, token, {APP_TOKEN: TOKEN, LONG: 'k'.repeat(5000)})).status, 201);
    assert.strictEqual((await rig.put('pad', app_files('Pad'), {}, token)).status, 201);
    assert.strictEqual((await rig.put('wiki', app_files('Wiki'), {}, other, {TEXT: 'k'.repeat(5000)})).status, 201);
    const before = [rig.containers(), env_kept(rig), rig.config_kept()];
    const cases = [
        ['pad', 'owners', token, 403, 'the token "an agent" may not copy the variables of owners: it has only the apps it made, notes, pad'],
        ['wiki', 'notes', other, 403, 'the token "another agent" may not copy the variables of notes: it has only the apps it made, wiki'],
        ['wiki', 'far', operator, 403, 'the token "an operator" may not copy the variables of far: it runs on a remote the token does not see'],
        ['pad', 'nothing', token, 404, 'No app named nothing'],
        ['pad', 'bare', undefined, 409, 'bare is not an app folder'],
        ['wiki', 'bare', operator, 409, 'bare is not an app folder'],
        ['pad', 'db', undefined, 409, 'db is not an app folder'],
        ['wiki', 'notes', operator, 413, 'Env too large: over 8192 bytes'],
    ];
    const answers = [];
    for (const [name, from, asker, status, error] of cases) {
        const refused = {status, body: {error, step: 'check', said: []}};
        answers.push(await rig.call('PUT', rig.path_of(name, {env_of: from}), Buffer.alloc(0), asker), await rig.call('PUT', `/api/v1/apps/${name}/env?of=${from}`, {}, asker));
        assert.deepStrictEqual(answers.slice(-2), [refused, refused], `${name} of ${from}`);
        if (status !== 413) {
            assert.deepStrictEqual(await rig.call('PUT', rig.path_of('shop', {env_of: from}), Buffer.alloc(0), asker), refused, `a new app of ${from}`);
        }
    }

    // A new app has no variables of its own to copy, whatever its name had before
    assert.deepStrictEqual((await rig.put('shop', app_files('Shop'), {env_of: 'shop'}, token)).body, {error: 'No app named shop', step: 'check', said: []});

    // On its way to another name it has them under neither for a moment
    rig.app.apps_renaming.add('notes');
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/pad/env?of=notes', {}, token), {status: 409, body: {error: 'Busy: rename in progress', step: 'check', said: []}});
    rig.app.apps_renaming.delete('notes');
    assert.deepStrictEqual([rig.containers(), env_kept(rig), rig.config_kept()], before);
    assert.deepStrictEqual([rig.app.files_sending.size, fs.existsSync(rig.folder_of('shop'))], [0, false]);

    // One not kept to its own sends new versions of every app folder of its remote, and copies from them
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/pad/env?of=owners', {}, operator), {status: 200, body: {env: ['APP_TOKEN'], env_left: []}});
    values_nowhere(rig, [TOKEN], answers);
    assert.deepStrictEqual([JSON.stringify(answers)].concat(rig.app.log_lines).filter(v => v.includes('kept in the config')), []);
});

// Away, the other app's remote has nothing to say of them: serviceman keeps them
test('the variables of an app whose remote is offline are copied all the same', async function (t) {
    const rig = await app_folder_rig(t, {}, ['vps1']);
    const far = await rig.machine_start('vps2');
    assert.strictEqual((await rig.put('notes', env_files(NAMES), {remote: 'vps2'}, undefined, {APP_URL: URL_1})).status, 201);
    far.kill('SIGKILL');
    await rig.until(() => (rig.app.remote_by_name.vps2.state.phase !== 'online'), 'vps2 is away');
    const made = await rig.put('notes-2', env_files(NAMES), {env_of: 'notes'});
    assert.deepStrictEqual([made.status, made.body.env], [201, ['APP_URL']], JSON.stringify(made.body));
    assert.deepStrictEqual(await shown(rig, 'notes-2'), [URL_1, null, null]);
});

test('an app that does not start with the copies is answered as with any others: what it had is back, and what it printed of them is masked', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.put('notes', env_files(NAMES), {}, undefined, {APP_URL: URL_BAD, APP_TOKEN: TOKEN});
    await rig.put('pad', picky_files(), {}, undefined, {APP_MODE: 'night'});
    const {pid} = rig.containers()['serviceman-notes'];
    const failed = [
        await rig.call('PUT', '/api/v1/apps/pad/env?of=notes', {}),
        await rig.put('pad', picky_files().concat(file('two.txt', '2')), {env_of: 'notes'}),
        await rig.put('shop', picky_files(), {env_of: 'notes'}),
    ];
    assert.deepStrictEqual(failed.map(v => [v.status, v.body.step, v.body.said, v.body.kept]), [[502, 'start', ['no way to *** as ***'], 'old'], [502, 'start', ['no way to *** as ***'], 'old'], [502, 'start', ['no way to *** as ***'], undefined]], JSON.stringify(failed));
    assert.deepStrictEqual([await rig.page_of('pad'), env_kept(rig)], [[200, 'night'], {notes: {APP_TOKEN: TOKEN, APP_URL: URL_BAD}, pad: {APP_MODE: 'night'}}]);
    assert.deepStrictEqual([fs.existsSync(rig.folder_of('shop')), rig.config_kept().services.map(v => v.name), rig.containers()['serviceman-notes'].pid], [false, ['notes', 'pad'], pid]);

    // So is what its bin/configure printed, in a new app and in a new version
    const loud = env_files(NAMES, [file('bin/configure', '#!/bin/sh\nprintf "%s is refused\\n" "$APP_TOKEN"\nexit 4\n', 0o755)]);
    for (const name of ['shop', 'pad']) {
        const configured = await rig.put(name, loud, {env_of: 'notes'});
        assert.deepStrictEqual([configured.status, configured.body.step, configured.body.said], [502, 'configure', ['*** is refused']], JSON.stringify(configured.body));
        failed.push(configured);
    }
    values_nowhere(rig, [URL_BAD, TOKEN], failed);
});

// An app that answers with the variables named, as JSON; `more` files beside its bin/run
function env_files(names, more = [])
{
    const program = `require('http').createServer((req, res) => res.end(JSON.stringify(${JSON.stringify(names)}.map(v => process.env[v])))).listen(Number(process.env.PORT), '0.0.0.0');`;
    return [file('bin/run', `#!/usr/bin/env node\n${program}\n`, 0o755)].concat(more);
}

// One that answers unless APP_URL is a bad one: with that it prints its variables and ends
function picky_files()
{
    const program = 'if (String(process.env.APP_URL).includes(\'//bad.\')) { console.log(`no way to ${process.env.APP_URL} as ${process.env.APP_TOKEN}`); process.exit(3); } require(\'http\').createServer((req, res) => res.end(process.env.APP_MODE)).listen(Number(process.env.PORT), \'0.0.0.0\');';
    return [file('bin/run', `#!/usr/bin/env node\n${program}\n`, 0o755)];
}

async function shown(rig, name)
{
    return JSON.parse((await rig.page_of(name))[1]);
}

function env_kept(rig)
{
    return JSON.parse(fs.readFileSync(path.join(rig.dir, 'data', 'secrets.json'), 'utf8')).env;
}

// The lines of the log about this, without what stands before their details
function lines_of(rig, subject)
{
    return rig.app.log_lines.filter(v => v.includes(`[${subject}] `)).map(v => v.split(`[${subject}] `)[1]);
}

// The answers, every file that serviceman and its remotes wrote but the one that keeps the variables,
// what docker was asked and what the log says: none of them has a value
function values_nowhere(rig, values, answers)
{
    const said = [['an answer', JSON.stringify(answers)], ['docker', JSON.stringify(rig.docker_commands())], ['the log', rig.app.log_lines.join('\n')]];
    for (const name of fs.readdirSync(rig.dir, {recursive: true})) {
        const from = path.join(rig.dir, name);
        if (fs.statSync(from).isFile() && (['data/secrets.json', 'docker.json'].includes(name) === false)) {
            said.push([name, fs.readFileSync(from, 'utf8')]);
        }
    }
    for (const value of values) {
        // In JSON, its quotes are escaped
        const written = [value, JSON.stringify(value).slice(1, -1)];
        assert.deepStrictEqual(said.filter(v => written.some(vv => v[1].includes(vv))).map(v => v[0]), [], value);
    }
}
