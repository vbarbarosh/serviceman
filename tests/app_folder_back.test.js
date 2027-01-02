const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const containers_kill = require('./containers_kill');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

const {file} = app_folder_rig;

test('an app removed and sent again by its token takes its folder back: the new files, the data it had, and a container made anew', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const folder = rig.folder_of('notes');
    assert.strictEqual((await rig.put('notes', keeper_files('Notes 1', [file('old.txt', 'of the first')]), {title: 'My notes'}, token, {APP_KEY: 'k-1'})).status, 201);
    fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'what it wrote');
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes', undefined, token)).status, 200);
    assert.deepStrictEqual([rig.tokens_kept()[0].apps, rig.tokens_kept()[0].apps_left], [[], [{name: 'notes', remote: 'vps1', folder}]]);
    const first = rig.containers()['serviceman-notes'];

    const back = await rig.put('notes', keeper_files('Notes 2', [file('bin/configure', '#!/bin/sh\ncp data/notes.txt configured.txt\n')]), {}, token);
    assert.deepStrictEqual([back.status, back.body.made, back.body.back, back.body.env, back.body.service.title, back.body.files], [201, true, true, [], 'notes', 2], JSON.stringify(back.body));
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes 2: what it wrote']);
    assert.deepStrictEqual(tree_of(rig, 'notes'), {'notes/bin/configure': '#!/bin/sh\ncp data/notes.txt configured.txt\n', 'notes/bin/run': back_program('Notes 2'), 'notes/configured.txt': 'what it wrote', 'notes/data/notes.txt': 'what it wrote'});
    assert.notStrictEqual(rig.containers()['serviceman-notes'].pid, first.pid);
    assert.deepStrictEqual([rig.tokens_kept()[0].apps, rig.tokens_kept()[0].apps_left, rig.config_kept().services.length], [['notes'], [], 1]);
    assert.ok(rig.app.log_lines.some(v => v.includes('[app_folder_put] service=notes made=true back=true remote=vps1 ')));

    // From then on it is an app like any other, and the owner's removal leaves the folder its token's too
    const next = await rig.put('notes', keeper_files('Notes 3'), {}, token);
    assert.deepStrictEqual([next.status, next.body.made, Object.hasOwn(next.body, 'back')], [200, false, false], JSON.stringify(next.body));
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/notes')).status, 200);
    const again = await rig.put('notes', keeper_files('Notes 4'), {}, token);
    assert.deepStrictEqual([again.status, again.body.back, await rig.page_of('notes')], [201, true, [200, 'Notes 4: what it wrote']], JSON.stringify(again.body));
});

test('the folder of an app removed is its own token\'s alone: refused to another, to the owner, and to everybody once the token is revoked', async function (t) {
    const rig = await app_folder_rig(t);
    await rig.machine_start('vps2', {SERVICEMAN_TEST_STATE: docker_apart(t)});
    const token = await rig.token_make('an agent', {remotes: ['vps1', 'vps2']});
    const other = await rig.token_make('another agent');
    const operator = await rig.token_make('an operator', {apps_own: false});
    assert.strictEqual((await rig.put('notes', keeper_files('Notes'), {}, token)).status, 201);
    assert.strictEqual((await rig.put('owners', keeper_files('Of the owner'))).status, 201);
    for (const name of ['notes', 'owners']) {
        assert.strictEqual((await rig.call('DELETE', `/api/v1/apps/${name}`)).status, 200);
    }
    async function is_refused(name, asker) {
        const before = tree_of(rig, name);
        const refused = {status: 409, body: {error: `Folder in use: ${rig.folder_of(name)} on vps1`, step: 'check', said: []}};
        assert.deepStrictEqual(await rig.call('PUT', rig.path_of(name), Buffer.alloc(0), asker), refused, 'before the zip is looked at');
        assert.deepStrictEqual(tree_of(rig, name), before);
    }
    for (const [name, asker] of [['notes', other], ['notes', operator], ['notes', undefined], ['owners', token], ['owners', undefined]]) {
        await is_refused(name, asker);
    }

    // On another remote the name is a new app's, which leaves the folder here as it is, and its token's
    const far = await rig.put('notes', keeper_files('Far'), {remote: 'vps2'}, token);
    assert.deepStrictEqual([far.status, Object.hasOwn(far.body, 'back'), await rig.page_of('notes')], [201, false, [200, 'Far: nothing yet']], JSON.stringify(far.body));
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes', undefined, token)).status, 200);
    assert.deepStrictEqual(rig.tokens_kept()[0].apps_left.map(v => v.remote), ['vps1', 'vps2']);
    assert.strictEqual((await rig.put('notes', keeper_files('Here'), {}, token)).body.back, true);
    assert.deepStrictEqual(rig.tokens_kept()[0].apps_left.map(v => v.remote), ['vps2']);

    // A folder that another service runs in is that one's
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes', undefined, token)).status, 200);
    const beside = {name: 'beside', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'node bin/run', cwd: `${rig.folder_of('notes')}/`, publish: {host: 'beside.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service: beside})).status, 200);
    await is_refused('notes', token);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/beside')).status, 200);
    await is_refused('notes', token);

    // Revoked, it takes nothing along for a token after it
    assert.strictEqual((await rig.put('pad', keeper_files('Pad'), {}, token)).status, 201);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/pad', undefined, token)).status, 200);
    assert.strictEqual((await rig.call('DELETE', `/api/v1/tokens/${rig.tokens_kept()[0].id}`)).status, 200);
    await is_refused('pad', await rig.token_make('an agent'));
});

test('one that fails in the folder it took back leaves it as it was, whatever step it failed at, and the next try has it', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const folder = rig.folder_of('notes');
    assert.strictEqual((await rig.put('notes', keeper_files('Notes 1', [file('bin/build', '#!/bin/sh\necho built > built.txt\n')]), {}, token)).status, 201);
    fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'what it wrote');
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes', undefined, token)).status, 200);
    const before = tree_of(rig, 'notes');
    const note = rig.tokens_kept()[0].apps_left;
    const cases = [
        ['check', 400, [file('index.html', '<p>')]],
        ['configure', 502, keeper_files('x', [file('bin/configure', '#!/bin/sh\necho no licence\nexit 4\n')])],
        ['build', 502, keeper_files('x', [file('bin/configure', '#!/bin/sh\necho configured > configured.txt\n'), file('bin/build', '#!/bin/sh\nexit 5\n')])],
        ['start', 502, [file('bin/run', '#!/bin/sh\necho no way\nexit 3\n')]],
    ];
    for (const [step, status, files] of cases) {
        for (const start of ['on_demand', 'always']) {
            const failed = await rig.put('notes', files, {start}, token, {APP_KEY: 'k-1'});
            assert.deepStrictEqual([failed.status, failed.body.step], [status, step], JSON.stringify(failed.body));
            assert.deepStrictEqual(tree_of(rig, 'notes'), before, step);
            assert.deepStrictEqual([rig.tokens_kept()[0].apps, rig.tokens_kept()[0].apps_left, rig.config_kept().services, rig.app.files_sending.size, env_kept(rig)], [[], note, [], 0, {}], step);
        }
    }
    assert.deepStrictEqual(rig.containers(), {});

    // What it changed in data/ before it failed stays changed, as of a new version that fails
    const wrote = await rig.put('notes', keeper_files('x', [file('bin/configure', '#!/bin/sh\necho more >> data/notes.txt\nexit 4\n')]), {}, token);
    assert.deepStrictEqual([wrote.status, fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8')], [502, 'what it wrotemore\n']);

    // A swap of its folder that was cut short long ago is for a person to look at
    fs.mkdirSync(`${folder}.old/data`, {recursive: true});
    const left = await rig.put('notes', keeper_files('Notes 2'), {}, token);
    assert.deepStrictEqual([left.status, left.body.error], [409, `${folder}.old left by an unfinished update: check it, then delete it`]);
    assert.deepStrictEqual(Object.keys(tree_of(rig, 'notes')), Object.keys(before));
    fs.rmSync(`${folder}.old`, {recursive: true});
    const back = await rig.put('notes', keeper_files('Notes 2'), {}, token);
    assert.deepStrictEqual([back.status, back.body.back, await rig.page_of('notes')], [201, true, [200, 'Notes 2: what it wrotemore\n']], JSON.stringify(back.body));
});

test('a folder that a person took away or emptied meanwhile is a new app\'s, and is noted no more', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const other = await rig.token_make('another agent');
    for (const [name, asker, empty] of [['gone', token, false], ['empty', token, true], ['others', other, false]]) {
        const folder = rig.folder_of(name);
        assert.strictEqual((await rig.put(name, keeper_files('First'), {}, token)).status, 201);
        fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'what it wrote');
        assert.strictEqual((await rig.call('DELETE', `/api/v1/apps/${name}`, undefined, token)).status, 200);
        fs.rmSync(folder, {recursive: true});
        if (empty) {
            fs.mkdirSync(folder);
        }
        const made = await rig.put(name, keeper_files('Second'), {}, asker);
        assert.deepStrictEqual([made.status, made.body.made, Object.hasOwn(made.body, 'back'), await rig.page_of(name)], [201, true, false, [200, 'Second: nothing yet']], JSON.stringify(made.body));
        assert.deepStrictEqual(rig.tokens_kept()[0].apps_left, [], name);
    }

    // What the other token's app leaves there now is that one's
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/others')).status, 200);
    assert.deepStrictEqual(rig.tokens_kept().map(v => v.apps_left.map(vv => vv.name)), [[], ['others']]);

    // One that fails where there was nothing leaves nothing, and no note of it
    const failed = await rig.put('shop', [file('bin/run', '#!/bin/sh\nexit 3\n')], {}, token);
    assert.deepStrictEqual([failed.status, fs.existsSync(rig.folder_of('shop')), rig.tokens_kept()[0].apps_left], [502, false, []]);
});

test('an app removed under its second name leaves the folder of that one; its first is free', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    assert.strictEqual((await rig.put('notes', keeper_files('Notes'), {}, token)).status, 201);
    fs.writeFileSync(path.join(rig.folder_of('notes'), 'data', 'notes.txt'), 'what it wrote');
    assert.strictEqual((await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token)).status, 200);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/pad', undefined, token)).status, 200);
    assert.deepStrictEqual(rig.tokens_kept()[0].apps_left, [{name: 'pad', remote: 'vps1', folder: rig.folder_of('pad')}]);
    const answers = [await rig.put('notes', keeper_files('New'), {}, token), await rig.put('pad', keeper_files('Pad'), {}, token)];
    assert.deepStrictEqual(answers.map(v => [v.status, v.body.back]), [[201, undefined], [201, true]], JSON.stringify(answers));
    assert.deepStrictEqual([await rig.page_of('notes'), await rig.page_of('pad')], [[200, 'New: nothing yet'], [200, 'Pad: what it wrote']]);
});

test('a remote that goes as an app takes its folder back keeps the data, and the next try has it', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const agent = await rig.machine_start('vps1');
    const token = await rig.token_make('an agent');
    const folder = rig.folder_of('notes');
    assert.strictEqual((await rig.put('notes', keeper_files('Notes 1'), {}, token)).status, 201);
    fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'what it wrote');
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/notes', undefined, token)).status, 200);

    // Over once the folder of the test is gone, whoever started it gone before
    const failing = rig.put('notes', keeper_files('x', [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ -e begun ]; do sleep 0.1; done\n')]), {}, token);
    await rig.until(() => fs.existsSync(path.join(folder, 'begun')), 'it is being configured');
    agent.kill('SIGKILL');
    const failed = await failing;
    assert.deepStrictEqual([failed.status, failed.body.step], [502, 'configure'], JSON.stringify(failed.body));
    assert.ok(failed.body.error.endsWith(`. Not cleaned up: its files in ${folder} on vps1`), failed.body.error);
    assert.strictEqual(rig.tokens_kept()[0].apps_left.length, 1);

    await rig.machine_start('vps1');
    const back = await rig.put('notes', keeper_files('Notes 2'), {}, token);
    assert.deepStrictEqual([back.status, back.body.back, await rig.page_of('notes')], [201, true, [200, 'Notes 2: what it wrote']], JSON.stringify(back.body));
    assert.deepStrictEqual(fs.readdirSync(path.dirname(folder)), ['notes']);
});

// An app that says what it keeps in data/, which it makes itself; `more` files beside its bin/run
function keeper_files(said, more = [])
{
    return [file('bin/run', back_program(said), 0o755)].concat(more);
}

function back_program(said)
{
    return `#!/usr/bin/env node
const fs = require('fs');
fs.mkdirSync('data', {recursive: true});
require('http').createServer((req, res) => res.end(${JSON.stringify(`${said}: `)} + (fs.existsSync('data/notes.txt') ? fs.readFileSync('data/notes.txt', 'utf8') : 'nothing yet'))).listen(Number(process.env.PORT), '0.0.0.0');
`;
}

// A docker of its own for a remote, in a folder apart from the rig's, which is gone before this is
function docker_apart(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-docker-'));
    const out = path.join(dir, 'docker.json');
    t.after(function () {
        containers_kill(out);
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return out;
}

// Every file of an app on vps1 with what is in it, and what stands beside its folder as its .new or .old
function tree_of(rig, name)
{
    const dir = path.dirname(rig.folder_of(name));
    const names = fs.readdirSync(dir).filter(v => ((v === name) || v.startsWith(`${name}.`))).flatMap(v => fs.readdirSync(path.join(dir, v), {recursive: true}).map(vv => path.join(v, vv)));
    return Object.fromEntries(names.filter(v => fs.statSync(path.join(dir, v)).isFile()).sort().map(v => [v, fs.readFileSync(path.join(dir, v), 'utf8')]));
}

function env_kept(rig)
{
    const from = path.join(rig.dir, 'data', 'secrets.json');
    return fs.existsSync(from) ? JSON.parse(fs.readFileSync(from, 'utf8')).env : {};
}
