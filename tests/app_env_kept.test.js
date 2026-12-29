const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const free_port = require('./free_port');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const {file} = app_folder_rig;
const TOKEN = 'perm:kept-here-alone';
const URL_1 = 'https://one.example.com';
const URL_2 = 'https://two.example.com';

// An app that answers with the variables named, as JSON
function env_files(names)
{
    const program = `require('http').createServer((req, res) => res.end(JSON.stringify(${JSON.stringify(names)}.map(v => process.env[v])))).listen(Number(process.env.PORT), '0.0.0.0');`;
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

function phase_of(rig, name)
{
    return rig.app.service_by_name[name].state.instances[0].phase;
}

test('the variables follow an app to its new name, and go when it is removed: the next app of that name has none of them', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.put('notes', env_files(['APP_TOKEN', 'APP_URL']), {}, undefined, {APP_TOKEN: TOKEN});
    const entry = rig.config_kept().services[0];
    const renamed = await rig.call('PUT', '/api/v1/services/notes', {service: Object.assign({}, entry, {name: 'board', publish: {host: 'board.localhost', port: 8080}})});
    assert.strictEqual(renamed.status, 200, JSON.stringify(renamed.body));
    assert.deepStrictEqual(env_kept(rig), {board: {APP_TOKEN: TOKEN}});
    assert.deepStrictEqual(await shown(rig, 'board'), [TOKEN, null]);

    // An app made under the name it had finds none of them, and one of the config neither
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/board')).status, 200);
    assert.deepStrictEqual(env_kept(rig), {});
    assert.ok(rig.app.log_lines.some(v => v.endsWith('[app_env_forgotten] service=board')));
    const made = await rig.call('POST', '/api/v1/services', {service: Object.assign({}, entry, {name: 'board', publish: {host: 'board.localhost', port: 8080}})});
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    assert.deepStrictEqual(await shown(rig, 'board'), [null, null]);

    // Nor one whose entry was taken out of the file by hand, and is there again after a restart
    fs.writeFileSync(path.join(rig.dir, 'data', 'secrets.json'), JSON.stringify({global: {}, services: {}, env: {shop: {APP_TOKEN: TOKEN}, board: {APP_URL: URL_1}}}));
    assert.strictEqual((await rig.put('shop', env_files(['APP_TOKEN', 'APP_URL']), {}, undefined, {APP_URL: URL_2})).status, 201);
    assert.deepStrictEqual([await shown(rig, 'shop'), env_kept(rig)], [[null, URL_2], {board: {APP_URL: URL_1}, shop: {APP_URL: URL_2}}]);
});

test('a variable the config has too is the call\'s from then on: it leaves the config once the app runs with it, and stays there when it fails', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.put('notes', env_files(['APP_URL', 'NODE_ENV', 'OLD']));
    const entry = Object.assign(rig.config_kept().services[0], {env: {APP_URL: URL_1, NODE_ENV: 'production', OLD: 'x'}});
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes', {service: entry})).status, 200);
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/apps')).body.apps[0].env, ['APP_URL', 'NODE_ENV', 'OLD']);

    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', {APP_URL: URL_2, OLD: null}), {status: 200, body: {env: ['APP_URL', 'NODE_ENV']}});
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_2, 'production', null]);
    assert.deepStrictEqual([rig.config_kept().services[0].env, env_kept(rig)], [{NODE_ENV: 'production'}, {notes: {APP_URL: URL_2}}]);

    // The entry changed under it, and what runs goes on: the next visit starts nothing
    const {pid} = rig.containers()['serviceman-notes'];
    assert.deepStrictEqual([await shown(rig, 'notes'), rig.containers()['serviceman-notes'].pid], [[URL_2, 'production', null], pid]);

    // The last one taken away leaves no env in the entry
    assert.deepStrictEqual((await rig.put('notes', env_files(['NODE_ENV']), {}, undefined, {NODE_ENV: null})).body.env, ['APP_URL']);
    assert.deepStrictEqual([await shown(rig, 'notes'), rig.config_kept().services[0].env, env_kept(rig)], [[null], undefined, {notes: {APP_URL: URL_2}}]);

    // A version that fails leaves the config's as they were
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes', {service: Object.assign({}, entry, {env: {NODE_ENV: 'production'}})})).status, 200);
    const failed = await rig.put('notes', [file('bin/run', '#!/bin/sh\nexit 1\n', 0o755)], {}, undefined, {NODE_ENV: 'test'});
    assert.deepStrictEqual([failed.status, failed.body.kept], [502, 'old'], JSON.stringify(failed.body));
    assert.deepStrictEqual([await shown(rig, 'notes'), rig.config_kept().services[0].env, env_kept(rig)], [['production'], {NODE_ENV: 'production'}, {notes: {APP_URL: URL_2}}]);
});

test('a kept variable is typed over or taken away on the app\'s page, where nothing is restarted for it: its next start has it', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.put('notes', env_files(['APP_TOKEN', 'APP_URL']), {}, undefined, {APP_TOKEN: TOKEN, APP_URL: URL_1});
    const {pid} = rig.containers()['serviceman-notes'];
    function save(more) {
        return rig.call('POST', '/api/v1/secrets', Object.assign({service: 'notes', env: true}, more));
    }
    const listed = (await rig.call('GET', '/api/v1/secrets')).body;
    assert.deepStrictEqual(listed, {global: [], services: [], env: [{service: 'notes', name: 'APP_TOKEN', length: TOKEN.length}, {service: 'notes', name: 'APP_URL', length: URL_1.length}]});
    assert.deepStrictEqual((await save({name: 'APP_URL', value: 'https://three.example.com'})).body.env[1], {service: 'notes', name: 'APP_URL', length: 25});
    assert.deepStrictEqual((await save({name: 'APP_TOKEN', value: ''})).body.env, [{service: 'notes', name: 'APP_URL', length: 25}]);
    assert.deepStrictEqual([rig.containers()['serviceman-notes'].pid, await shown(rig, 'notes')], [pid, [TOKEN, URL_1]], 'it runs on as it is');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/restart')).status, 202);
    await rig.until(async () => (phase_of(rig, 'notes') === 'running') && (rig.containers()['serviceman-notes'].pid !== pid), 'it runs again');
    assert.deepStrictEqual(await shown(rig, 'notes'), [null, 'https://three.example.com']);

    // One that sleeps stays asleep, and wakes with what was typed: the container it slept in, which a
    // machine's door would wake as it is, goes
    await rig.call('POST', '/api/v1/services/notes/stop');
    await rig.until(() => (phase_of(rig, 'notes') === 'stopped'), 'it is stopped');
    assert.deepStrictEqual(Object.keys(rig.containers()), ['serviceman-notes']);
    assert.strictEqual((await save({name: 'APP_URL', value: URL_2})).status, 200);
    assert.deepStrictEqual([phase_of(rig, 'notes'), Object.keys(rig.containers()), rig.app.service_by_name.notes.state.work], ['stopped', [], null]);
    assert.deepStrictEqual(await shown(rig, 'notes'), [null, URL_2]);

    // Only what is kept, and only what can be
    const cases = [
        [{name: 'APP_TOKEN', value: 'x'}, 404, 'no variable APP_TOKEN is kept for notes'],
        [{name: 'APP_URL', value: 'two\nlines'}, 400, 'APP_URL: a value is one line, and this one has a line break or a zero byte in it'],
        [{name: 'APP_URL', value: 8080}, 400, 'APP_URL: a value is a text, or null to take the variable away'],
        [{name: 'APP_URL', value: 'k'.repeat(9000)}, 413, 'the variables of notes are above 8192 bytes: that is the most an app keeps'],
        [{name: 'APP_URL', value: 'x', service: 'shop'}, 404, 'no service named shop'],
        [{name: 'APP_URL', value: 'x', service: ''}, 404, 'no service named '],
    ];
    for (const [more, status, error] of cases) {
        assert.deepStrictEqual(await save(more), {status, body: {error}});
    }
    rig.app.service_by_name.notes.state.work = 'taking its new version';
    assert.deepStrictEqual(await save({name: 'APP_URL', value: 'x'}), {status: 409, body: {error: 'notes is busy taking its new version: try again when it is done'}});
    rig.app.service_by_name.notes.state.work = null;
    assert.deepStrictEqual(env_kept(rig), {notes: {APP_URL: URL_2}});
    assert.strictEqual(rig.app.log_lines.some(v => v.includes('three.example.com')), false);
});

test('a program on the machine itself is given its variables by the owner the same way, in its environment and on no line', async function (t) {
    const port = await free_port();
    const rig = await app_folder_rig(t, {services: [
        {name: 'tool', type: 'shell', remote: 'vps1', command: `node -e "require('http').createServer((req, res) => res.end(JSON.stringify([process.env.APP_TOKEN, process.env.MODE]))).listen(${port}, '127.0.0.1')"`, env: {MODE: 'plain'}, policy: {start: 'on_demand'}, publish: {host: 'tool.localhost', port}},
    ]});
    assert.deepStrictEqual(await shown(rig, 'tool'), [null, 'plain']);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/tool/env', {APP_TOKEN: TOKEN}), {status: 200, body: {env: ['APP_TOKEN', 'MODE']}});
    assert.deepStrictEqual(await shown(rig, 'tool'), [TOKEN, 'plain']);
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/tool/env', {MODE: 'kept'}), {status: 200, body: {env: ['APP_TOKEN', 'MODE']}});
    assert.deepStrictEqual([await shown(rig, 'tool'), rig.config_kept().services[0].env], [[TOKEN, 'kept'], undefined]);
    assert.strictEqual(rig.app.log_lines.some(v => v.includes(TOKEN)), false);
});

test('an app whose machine went back to an older agent does not start without its variables: it says why', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.put('notes', env_files(['APP_TOKEN']), {}, undefined, {APP_TOKEN: TOKEN});
    await rig.call('POST', '/api/v1/services/notes/stop');
    await rig.until(() => (phase_of(rig, 'notes') === 'stopped'), 'it is stopped');
    const resources = rig.app.remote_by_name.vps1.state.resources;
    resources.can = resources.can.filter(v => (v !== 'program_env_file'));
    await rig.call('POST', '/api/v1/services/notes/start');
    const service = rig.app.service_by_name.notes;
    await rig.until(() => ((service.state.last_error || '') !== ''), 'it is refused');
    assert.match(service.state.last_error, /the agent on vps1 is from before the variables kept for an app — its page says how it updates/);
});
