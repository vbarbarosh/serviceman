const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const {file} = app_folder_rig;
// As a tracker gives one: every character a header, a shell or a docker line would make another of
const TOKEN = 'perm:dXNlcg==.UHJv amVjdA==.a+b/c$HOME"\'\\n#1';
const URL_1 = 'https://one.example.com/?a=1&b=2 #c';
const URL_2 = 'https://two.example.com';
const NAMES = ['APP_URL', 'APP_TOKEN'];

// An app that answers with the variables named, as JSON; `more` files beside its bin/run
function env_files(names, more = [])
{
    const program = `require('http').createServer((req, res) => res.end(JSON.stringify(${JSON.stringify(names)}.map(v => process.env[v])))).listen(Number(process.env.PORT), '0.0.0.0');`;
    return [file('bin/run', `#!/usr/bin/env node\n${program}\n`, 0o755)].concat(more);
}

// One that answers unless APP_URL is a bad one: with that it prints its variables and ends
function picky_files()
{
    const program = 'if (process.env.APP_URL.includes(\'//bad.\')) { console.log(`no way to ${process.env.APP_URL} as ${process.env.APP_TOKEN}`); process.exit(3); } require(\'http\').createServer((req, res) => res.end(process.env.APP_URL)).listen(Number(process.env.PORT), \'0.0.0.0\');';
    return [file('bin/run', `#!/usr/bin/env node\n${program}\n`, 0o755)];
}

async function shown(rig, name)
{
    return JSON.parse((await rig.page_of(name))[1]);
}

function secrets_kept(rig)
{
    return JSON.parse(fs.readFileSync(path.join(rig.dir, 'data', 'secrets.json'), 'utf8'));
}

// Every file serviceman and its machines wrote but the one that keeps the variables, what docker was
// asked and what the log says: none of them has a value
function values_nowhere(rig, values)
{
    const left = [];
    for (const name of fs.readdirSync(rig.dir, {recursive: true})) {
        const from = path.join(rig.dir, name);
        if (fs.statSync(from).isFile() && (['data/secrets.json', 'docker.json'].includes(name) === false)) {
            left.push([name, fs.readFileSync(from, 'utf8')]);
        }
    }
    left.push(['docker', JSON.stringify(rig.docker_commands())], ['the log', rig.app.log_lines.join('\n')]);
    for (const value of values) {
        assert.deepStrictEqual(left.filter(v => v[1].includes(value)).map(v => v[0]), [], value);
    }
}

test('an app finds the variables of its call from bin/configure on, and its next versions find them too; no value is anywhere but in secrets.json', async function (t) {
    const rig = await app_folder_rig(t);
    const made = await rig.put('notes', env_files(NAMES, [
        file('bin/configure', '#!/bin/sh\nprintf %s "$APP_URL" | md5sum > configured.txt\n', 0o755),
        file('bin/build', '#!/bin/sh\nprintf %s "$APP_TOKEN" | md5sum > built.txt\n', 0o755),
    ]), {}, undefined, {APP_URL: URL_1, APP_TOKEN: TOKEN});
    assert.strictEqual(made.status, 201, JSON.stringify(made.body));
    assert.deepStrictEqual(made.body.env, ['APP_TOKEN', 'APP_URL']);
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_1, TOKEN]);
    assert.deepStrictEqual(['configured.txt', 'built.txt'].map(v => fs.readFileSync(path.join(rig.folder_of('notes'), v), 'utf8').slice(0, 32)), [URL_1, TOKEN].map(v => crypto.createHash('md5').update(v).digest('hex')));

    // Kept as the secrets are, and docker was given them in a file that is gone
    const kept = path.join(rig.dir, 'data', 'secrets.json');
    assert.strictEqual(fs.statSync(kept).mode & 0o777, 0o600);
    assert.deepStrictEqual(secrets_kept(rig), {global: {}, services: {}, env: {notes: {APP_TOKEN: TOKEN, APP_URL: URL_1}}});
    assert.strictEqual(rig.config_kept().services[0].env, undefined);
    assert.strictEqual(rig.docker_commands().filter(v => / --env-file \S+\.env /.test(v)).length, 3, 'bin/configure, bin/build and bin/run');
    assert.deepStrictEqual(fs.readdirSync(path.join(rig.dir, 'vps1', 'secrets')), []);
    values_nowhere(rig, [URL_1, TOKEN]);

    // They are said by name, to the owner here
    const [listed] = (await rig.call('GET', '/api/v1/apps')).body.apps;
    assert.deepStrictEqual([listed.name, listed.env], ['notes', ['APP_TOKEN', 'APP_URL']]);

    // A version that brings none keeps them; one that brings some goes over them, null takes one away
    const next = await rig.put('notes', env_files(NAMES.concat('NODE_ENV')));
    assert.deepStrictEqual([next.status, next.body.env], [200, ['APP_TOKEN', 'APP_URL']], JSON.stringify(next.body));
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_1, TOKEN, null]);
    const third = await rig.put('notes', env_files(NAMES.concat('NODE_ENV')), {}, undefined, {APP_URL: URL_2, APP_TOKEN: null, NODE_ENV: ''});
    assert.deepStrictEqual([third.status, third.body.env], [200, ['APP_URL', 'NODE_ENV']], JSON.stringify(third.body));
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_2, null, '']);
    values_nowhere(rig, [URL_1, URL_2, TOKEN]);
});

test('the variables of an app that runs are changed by a call of their own, answered once it answers with them; one that sleeps wakes with them', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.put('notes', env_files(NAMES), {}, undefined, {APP_URL: URL_1});
    const first = rig.containers()['serviceman-notes'];
    const changed = await rig.call('PUT', '/api/v1/apps/notes/env', {APP_TOKEN: TOKEN});
    assert.deepStrictEqual(changed, {status: 200, body: {env: ['APP_TOKEN', 'APP_URL']}});
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_1, TOKEN]);
    const second = rig.containers()['serviceman-notes'];
    assert.notStrictEqual(second.pid, first.pid);

    // Nothing in it is new: it runs on
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', {APP_TOKEN: TOKEN, NOT_THERE: null}), {status: 200, body: {env: ['APP_TOKEN', 'APP_URL']}});
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', {}), {status: 200, body: {env: ['APP_TOKEN', 'APP_URL']}});
    assert.strictEqual(rig.containers()['serviceman-notes'].pid, second.pid);

    // Asleep, it stays so. The container it slept in goes: a machine's door would wake it as it is
    await rig.call('POST', '/api/v1/services/notes/stop');
    await rig.until(() => rig.app.service_by_name.notes.state.instances[0].phase === 'stopped', 'it is stopped');
    assert.deepStrictEqual(await rig.call('PUT', '/api/v1/apps/notes/env', {APP_URL: URL_2, APP_TOKEN: null}), {status: 200, body: {env: ['APP_URL']}});
    assert.deepStrictEqual([rig.app.service_by_name.notes.state.instances[0].phase, Object.keys(rig.containers())], ['stopped', []]);
    assert.deepStrictEqual(await shown(rig, 'notes'), [URL_2, null]);
    values_nowhere(rig, [URL_1, URL_2, TOKEN]);
    assert.deepStrictEqual(rig.app.log_lines.filter(v => v.includes('[app_env_put]')).map(v => v.split('[app_env_put] ')[1]), ['service=notes set=["APP_TOKEN"] taken=[]', 'service=notes set=["APP_URL"] taken=["APP_TOKEN"]']);
});

test('an app that does not start with its new variables runs with the ones before again, whichever call brought them, and what it printed of them is masked', async function (t) {
    const rig = await app_folder_rig(t);
    const before = {APP_URL: URL_1, APP_TOKEN: TOKEN};
    await rig.put('notes', picky_files(), {}, undefined, before);
    const bad = {APP_URL: 'https://bad.example.com'};
    const failed = await rig.call('PUT', '/api/v1/apps/notes/env', bad);
    const {error, ...rest} = failed.body;
    assert.match(error, /^notes did not start with its new variables, and runs with the ones before again: its program ended \(code 3\) before anything answered/);
    assert.deepStrictEqual([failed.status, rest], [502, {step: 'start', said: ['no way to *** as ***'], kept: 'old'}]);
    assert.deepStrictEqual(await rig.page_of('notes'), [200, URL_1]);
    assert.deepStrictEqual(secrets_kept(rig).env, {notes: before});

    // The same of a version: the one before is back, with its own
    const version = await rig.put('notes', picky_files().concat(file('two.txt', '2')), {}, undefined, bad);
    assert.deepStrictEqual([version.status, version.body.step, version.body.said, version.body.kept], [502, 'start', ['no way to *** as ***'], 'old'], JSON.stringify(version.body));
    assert.deepStrictEqual([await rig.page_of('notes'), fs.existsSync(path.join(rig.folder_of('notes'), 'two.txt'))], [[200, URL_1], false]);
    assert.deepStrictEqual(secrets_kept(rig).env, {notes: before});

    // And of one whose bin/configure fails, before anything of the app was started with them
    const configure = await rig.put('notes', picky_files().concat(file('bin/configure', '#!/bin/sh\nprintf "asking %s\\n" "$APP_URL"\nprintf "%s is refused\\n" "$APP_TOKEN" >&2\nexit 1\n', 0o755)), {}, undefined, {APP_URL: URL_2});
    assert.deepStrictEqual([configure.status, configure.body.step, configure.body.said.toSorted(), configure.body.kept], [502, 'configure', ['*** is refused', 'asking ***'], 'old'], JSON.stringify(configure.body));
    assert.match(configure.body.error, /\*\*\* is refused$/);
    assert.deepStrictEqual([await rig.page_of('notes'), secrets_kept(rig).env], [[200, URL_1], {notes: before}]);

    // A new app that fails leaves none
    const made = await rig.put('shop', picky_files(), {}, undefined, bad);
    assert.deepStrictEqual([made.status, made.body.step, made.body.said], [502, 'start', ['no way to *** as undefined']], JSON.stringify(made.body));
    assert.deepStrictEqual(secrets_kept(rig).env, {notes: before});
    values_nowhere(rig, [URL_1, URL_2, TOKEN, 'https://bad.example.com']);
});
