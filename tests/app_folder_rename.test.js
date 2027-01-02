const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');

const {app_files, file} = app_folder_rig;
// An app that says what it was given and what it keeps, and where it stands
const TELLER = [file('bin/run', `#!/usr/bin/env node
require('http').createServer((req, res) => res.end([process.env.APP_KEY, require('fs').readFileSync('data/notes.txt', 'utf8')].join(' '))).listen(Number(process.env.PORT), '0.0.0.0');
`, 0o755), file('bin/configure', '#!/bin/sh\nmkdir -p data\n[ -e data/notes.txt ] || echo "the notes" > data/notes.txt\n', 0o755)];
// One that answers as pad only once it is let go
const HELD = [Object.assign({}, app_files('Held')[0], {name: 'server.js'}), file('bin/run', '#!/bin/sh\nwhile [ "$(basename "$PWD")" = pad ] && [ ! -e go ]; do sleep 0.02; done\nexec node server.js\n', 0o755)];

test('an app given another name by the token that made it runs on under it with its data and its variables; the old name is free at once, on the same remote too', async function (t) {
    const rig = await app_folder_rig(t, {apps: {domain: 'apps.example.com'}, boards: [{name: 'home', machines: ['vps1'], apps: ['crm']}], services: [{name: 'crm', type: 'files', publish: {host: 'crm.localhost'}}]});
    const token = await rig.token_make('an agent');
    const made = await rig.put('notes', TELLER, {title: 'My notes', beside: 'crm', start: 'always'}, token, {APP_KEY: 'k-1'});
    assert.strictEqual(made.status, 201, JSON.stringify(made.body));
    assert.strictEqual((await rig.put('wiki', app_files('Wiki'), {beside: 'crm'}, token)).status, 201);
    fs.writeFileSync(path.join(rig.folder_of('notes'), 'data', 'notes.txt'), 'what it wrote');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'k-1 what it wrote']);

    const renamed = await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token);
    assert.strictEqual(renamed.status, 200, JSON.stringify(renamed.body));
    const {service, ...answered} = renamed.body;
    assert.deepStrictEqual(answered, {name: 'pad', remote: 'vps1', image: 'node:26-alpine', devices: [], address: `http://pad.localhost:${rig.port}/`, tailnet: null, public: 'pad.apps.example.com', boards: ['home'], env: ['APP_KEY']});
    assert.deepStrictEqual([service.name, service.title, service.phase, service.remotes], ['pad', 'My notes', 'running', ['vps1']]);
    assert.deepStrictEqual([await rig.page_of('pad'), (await rig.page_of('notes'))[0]], [[200, 'k-1 what it wrote'], 404]);

    // Nothing has the old name any more: the config, the remote, its docker, the token, the boards
    const entry = {name: 'pad', title: 'My notes', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: rig.folder_of('pad'), publish: {hosts: ['pad.apps.example.com', 'pad.localhost'], port: 8080}, policy: {start: 'always'}};
    assert.deepStrictEqual(rig.config_kept().services[1], entry, 'in its place in the config');
    assert.deepStrictEqual([rig.config_kept().boards[0].apps, rig.tokens_kept()[0].apps], [['crm', 'pad', 'wiki'], ['pad', 'wiki']]);
    assert.deepStrictEqual([fs.readdirSync(path.dirname(rig.folder_of('pad'))).sort(), Object.keys(rig.containers()).sort()], [['pad', 'wiki'], ['serviceman-pad', 'serviceman-wiki']]);
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/apps', undefined, token)).body.apps.map(v => [v.name, v.phase, v.env]), [['pad', 'running', ['APP_KEY']], ['wiki', 'running', []]]);

    // Its next version goes over it under the new name, in its place
    const next = await rig.put('pad', app_files('Pad 2'), {}, token);
    assert.deepStrictEqual([next.status, next.body.made, next.body.env], [200, false, ['APP_KEY']], JSON.stringify(next.body));
    assert.deepStrictEqual([await rig.page_of('pad'), fs.readFileSync(path.join(rig.folder_of('pad'), 'data', 'notes.txt'), 'utf8')], [[200, 'Pad 2'], 'what it wrote']);

    // And the old name is a new app's, with nothing of the one that had it
    const again = await rig.put('notes', TELLER, {}, token);
    assert.deepStrictEqual([again.status, again.body.made, again.body.env, again.body.boards], [201, true, [], []], JSON.stringify(again.body));
    assert.deepStrictEqual([await rig.page_of('notes'), await rig.page_of('pad')], [[200, ' the notes\n'], [200, 'Pad 2']]);
    assert.deepStrictEqual(rig.tokens_kept()[0].apps, ['pad', 'wiki', 'notes']);
    assert.deepStrictEqual([rig.app.files_sending.size, rig.app.apps_renaming.size], [0, 0]);
});

// What the owner gave it beside its entry: the names a door answers, a forward of its port, a service
// that is given a folder of it, a secret
test('what names the app elsewhere in the config names it after', async function (t) {
    const rig = await app_folder_rig(t);
    assert.strictEqual((await rig.put('notes', app_files('Notes'))).status, 201);
    const folder = rig.folder_of('notes');
    await config_save(rig, function (json) {
        json.remotes[0].inbound = {'notes.example.com': 'notes'};
        json.remotes[0].log_dirs = [{path: `${folder}/log/*.log`, service: 'visits'}, '/var/log/nginx'];
        json.forwards = [{label: 'notes on the other', service: 'notes', from: {remote: 'vps1', port: 8080}, to: {remote: 'vps2', port: 18080}}];
        json.mounts = [{label: 'photos', from: {remote: 'vps1', path: `${folder}/data/photos`}, to: {remote: 'vps2', path: `${folder}/data/photos`}}];
        json.services[0].run_args = ['--label', `folder=${folder}`];
        json.services.push({name: 'files', type: 'docker', remote: 'vps1', image: 'demo/files', volumes: [`${folder}/data:/srv`, `${folder}-old:/old`], publish: {host: 'files.localhost', port: 8080}});
        json.services.push({name: 'far', type: 'docker', remote: 'vps2', image: 'demo/files', volumes: [`${folder}/data:/srv`], publish: {host: 'far.localhost', port: 8080}});
    });
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: 'notes', name: 'TOKEN', value: 'of the owner'})).status, 200);
    fs.mkdirSync(`${folder}.old`);
    fs.writeFileSync(path.join(`${folder}.old`, 'note'), 'the version before');

    const renamed = await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad', title: ' My pad '});
    assert.deepStrictEqual([renamed.status, renamed.body.service.title], [200, 'My pad'], JSON.stringify(renamed.body));
    const now = rig.config_kept();
    assert.deepStrictEqual([now.remotes[0].inbound, now.forwards.map(v => v.service), now.services[0].title, now.services[0].run_args], [{'notes.example.com': 'pad'}, ['pad'], 'My pad', ['--label', `folder=${rig.folder_of('pad')}`]]);
    assert.deepStrictEqual([now.remotes[0].log_dirs, now.mounts[0].from.path, now.mounts[0].to.path], [[{path: `${rig.folder_of('pad')}/log/*.log`, service: 'visits'}, '/var/log/nginx'], `${rig.folder_of('pad')}/data/photos`, `${folder}/data/photos`]);
    assert.deepStrictEqual(now.services.slice(1).map(v => v.volumes), [[`${rig.folder_of('pad')}/data:/srv`, `${folder}-old:/old`], [`${folder}/data:/srv`]], 'on its remote alone');
    assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(rig.dir, 'data', 'secrets.json'), 'utf8')).services), ['pad']);
    assert.deepStrictEqual([fs.readFileSync(path.join(`${rig.folder_of('pad')}.old`, 'note'), 'utf8'), fs.readdirSync(path.dirname(folder)).sort()], ['the version before', ['pad', 'pad.old']]);
});

test('an app asleep stays asleep under its new name, and one stopped by hand waits for Start', async function (t) {
    const rig = await app_folder_rig(t);
    for (const [name, start] of [['notes', 'on_demand'], ['bot', 'always']]) {
        assert.strictEqual((await rig.put(name, app_files(name), {start})).status, 201);
        assert.strictEqual((await rig.call('POST', `/api/v1/services/${name}/stop`)).status, 202);
        await rig.until(() => (rig.containers()[`serviceman-${name}`].running === false), 'it is stopped');
        const renamed = await rig.call('PATCH', `/api/v1/apps/${name}`, {name: `${name}-2`});
        assert.deepStrictEqual([renamed.status, renamed.body.service.phase, renamed.body.remote], [200, 'stopped', 'vps1'], JSON.stringify(renamed.body));
    }
    assert.deepStrictEqual(rig.containers(), {}, 'neither is made again before it starts');
    assert.deepStrictEqual(await rig.page_of('notes-2'), [200, 'notes'], 'a visit wakes it');
    assert.notStrictEqual((await rig.page_of('bot-2'))[0], 200);
    assert.strictEqual((await rig.call('POST', '/api/v1/services/bot-2/start')).status, 202);
    await rig.until(async () => ((await rig.page_of('bot-2'))[1] === 'bot'), 'Start starts it');
});

test('a new title alone, and a name and a title it has, restart nothing; a title needs no remote', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const agent = await rig.machine_start('vps1');
    const token = await rig.token_make('an agent');
    assert.strictEqual((await rig.put('notes', app_files('Notes'), {title: 'My notes'}, token)).status, 201);
    const before = [rig.containers(), rig.docker_commands()];
    async function title_after(body) {
        const answer = await rig.call('PATCH', '/api/v1/apps/notes', body, token);
        assert.deepStrictEqual([answer.status, answer.body.name, answer.body.service.phase], [200, 'notes', 'running'], JSON.stringify(answer.body));
        return [answer.body.service.title, rig.config_kept().services[0].title];
    }
    const config = rig.config_kept();
    for (const body of [{name: 'notes', title: 'My notes'}, {name: 'notes'}, {title: 'My notes '}]) {
        assert.deepStrictEqual(await title_after(body), ['My notes', 'My notes']);
    }
    assert.deepStrictEqual([rig.config_kept(), rig.app.log_lines.some(v => v.includes('[app_title_put]'))], [config, false]);
    assert.deepStrictEqual(await title_after({title: 'A pad'}), ['A pad', 'A pad']);
    assert.deepStrictEqual(await title_after({name: 'notes', title: ''}), ['notes', undefined], 'taken away, it is called by its name');
    assert.deepStrictEqual(await title_after({title: 'notes'}), ['notes', undefined]);
    assert.deepStrictEqual([rig.containers(), rig.docker_commands()], before, 'docker was asked nothing');

    // A save of something else after it finds the app as it is
    assert.deepStrictEqual(await title_after({title: 'A pad'}), ['A pad', 'A pad']);
    const saved = await config_save(rig, function (json) {
        json.boards = [{name: 'home', apps: ['notes']}];
    });
    assert.deepStrictEqual([saved.notes, rig.containers()], [[], before[0]]);

    agent.kill('SIGKILL');
    await rig.until(() => (rig.app.remote_by_name.vps1.state.phase !== 'online'), 'vps1 is away');
    const away = await rig.call('PATCH', '/api/v1/apps/notes', {title: 'Away'}, token);
    assert.deepStrictEqual([away.status, away.body.service.title], [200, 'Away'], JSON.stringify(away.body));
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad', title: 'x'}, token), {status: 409, body: {error: 'vps1 is offline', step: 'check', said: []}});
    assert.strictEqual(rig.config_kept().services[0].title, 'Away');
});

// Nobody is answered by the old name for good: who came while the app was between the two names gets
// it, and the start they asked for makes nothing under the old one
test('a visitor who comes while the app is being renamed waits, and gets it', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    await rig.machine_start('vps1', {SERVICEMAN_TEST_STOP_MS: '400'});
    assert.strictEqual((await rig.put('notes', app_files('Notes'))).status, 201);
    const renamed = rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'});
    await rig.until(() => (rig.app.service_by_name.notes.state.hold_promise !== null), 'it is being stopped');
    assert.strictEqual(rig.app.service_by_name.notes.state.doing, 'renaming to pad');
    assert.deepStrictEqual([await rig.page_of('notes'), (await renamed).status], [[200, 'Notes'], 200]);
    assert.deepStrictEqual([fs.readdirSync(path.dirname(rig.folder_of('pad'))), Object.keys(rig.containers()), rig.config_kept().services.map(v => v.name)], [['pad'], ['serviceman-pad'], ['pad']]);
    assert.deepStrictEqual([rig.app.service_by_name.pad.state.work, rig.app.service_by_name.pad.state.doing], [null, null]);
});

test('a rename that is wrong is refused before anything is touched, with its step and in words', async function (t) {
    const rig = await app_folder_rig(t, {services: [
        {name: 'far', type: 'external', publish: {host: 'far.localhost'}, upstream: '127.0.0.1:1'},
        {name: 'bare', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/bare', publish: {host: 'bare.localhost', port: 8080}},
        {name: 'away', type: 'shell', remote: 'vps2', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/away', publish: {host: 'away.localhost', port: 8080}},
        {name: 'db', type: 'docker', remote: 'vps1', image: 'demo/db', publish: {host: 'db.localhost', port: 8080}},
    ]});
    const token = await rig.token_make('an agent');
    const other = await rig.token_make('another agent');
    assert.strictEqual((await rig.put('notes', app_files('Notes'), {}, token, {APP_KEY: 'k-1'})).status, 201);
    assert.strictEqual((await rig.put('wiki', app_files('Wiki'), {}, other)).status, 201);
    assert.strictEqual((await rig.put('gone', app_files('Gone'), {}, token)).status, 201);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/apps/gone', undefined, token)).status, 200);
    assert.strictEqual((await rig.page_of('db'))[0], 200);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/db')).status, 200);
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: 'vault', name: 'TOKEN', value: 'of the owner'})).status, 200);
    fs.mkdirSync(path.join(rig.folder_of('half.new')), {recursive: true});
    fs.mkdirSync(path.join(rig.folder_of('notes.new')));
    fs.writeFileSync(path.join(rig.folder_of('half.new'), '.env'), 'left here');
    const before = [rig.config_kept(), rig.containers(), rig.tokens_kept().map(v => v.apps), fs.readdirSync(path.dirname(rig.folder_of('notes')))];

    const no_body = 'Invalid body: name, title or both, each a text';
    const cases = [
        ['notes', {}, 400, no_body],
        ['notes', {name: null}, 400, no_body],
        ['notes', {name: 5, title: 'x'}, 400, no_body],
        ['notes', {name: 'pad', title: ['x']}, 400, no_body],
        ['notes', {name: 'My pad'}, 400, 'Invalid name My pad: only a-z, 0-9, - and _'],
        ['notes', {name: ''}, 400, 'Invalid name : only a-z, 0-9, - and _'],
        ['notes', {name: '../pad'}, 400, 'Invalid name ../pad: only a-z, 0-9, - and _'],
        ['notes', {name: 'serviceman'}, 400, 'publish.host: "serviceman.localhost" is the control page hostname'],
        ['notes', {name: 'wiki'}, 409, 'Name wiki is taken'],
        ['notes', {name: 'far', title: 'x'}, 409, 'Name far is taken'],
        ['notes', {name: 'gone'}, 409, `Folder in use: ${rig.folder_of('gone')} on vps1`],
        ['notes', {name: 'half'}, 409, `Folder in use: ${rig.folder_of('half.new')} on vps1`],
        ['notes', {name: 'db'}, 409, 'Container serviceman-db already exists on vps1'],
        ['notes', {name: 'vault'}, 409, 'Secrets of vault already exist: delete them in Secrets'],
    ];
    for (const [name, body, status, error] of cases) {
        assert.deepStrictEqual(await rig.call('PATCH', `/api/v1/apps/${name}`, body, token), {status, body: {error, step: 'check', said: []}}, JSON.stringify(body));
    }
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', Buffer.from('name=pad'), token).then(v => [v.status, v.body.step]), [400, 'check']);
    for (const [name, error] of [['bare', 'bare is not an app folder'], ['far', 'far is not an app folder'], ['away', 'vps2 is offline']]) {
        assert.deepStrictEqual(await rig.call('PATCH', `/api/v1/apps/${name}`, {name: 'pad'}), {status: 409, body: {error, step: 'check', said: []}});
    }
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/shop', {name: 'pad'}), {status: 404, body: {error: 'No app named shop', step: 'check', said: []}});

    // For a token it is as its DELETE is
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/shop', {name: 'pad'}, token), {status: 404, body: {error: 'No app named shop'}});
    for (const body of [{name: 'pad'}, {title: 'Mine now'}]) {
        assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', body, other), {status: 403, body: {error: 'the token "another agent" may not rename notes: it has only the apps it made, wiki'}});
    }
    const operator = await rig.token_make('an operator', {apps_own: false});
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/bare', {name: 'pad'}, operator), {status: 403, body: {error: 'the token "an operator" may not rename bare: it is no app folder run in an image'}});
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/away', {name: 'pad'}, operator), {status: 403, body: {error: 'the token "an operator" may not rename away: it runs on a remote the token does not see'}});
    const sender = await rig.token_make('a sender', {rights: ['apps'], apps_own: false});
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, sender), {status: 403, body: {error: 'the token "a sender" may not rename an app'}});

    assert.deepStrictEqual([rig.config_kept(), rig.containers(), rig.tokens_kept().slice(0, 2).map(v => v.apps), fs.readdirSync(path.dirname(rig.folder_of('notes')))], before);
    assert.deepStrictEqual([await rig.page_of('notes'), rig.app.files_sending.size, rig.app.apps_renaming.size, rig.app.service_by_name.notes.state.work], [[200, 'Notes'], 0, 0, null]);

    // An empty folder in the new name's place is in nobody's way
    fs.mkdirSync(rig.folder_of('pad'));
    assert.strictEqual((await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token)).status, 200);
    assert.deepStrictEqual(await rig.page_of('pad'), [200, 'Notes']);
});

// What mounted it knows its old path alone, after a restart of the remote at the latest
test('an app with something mounted in its folder keeps its name until that is taken off', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const mount = path.join(rig.folder_of('notes'), 'data', 'photos');
    const preload = path.join(rig.dir, 'mounted.js');
    fs.writeFileSync(preload, `const fs = require('fs');
const read = fs.readFileSync;
fs.readFileSync = (file, ...rest) => read(file, ...rest) + ((file === '/proc/self/mountinfo') ? ${JSON.stringify(`36 35 0:52 / ${mount} rw,relatime - fuse.sshfs photos rw\n`)} : '');
`);
    await rig.machine_start('vps1', {NODE_OPTIONS: `--require=${preload}`});
    assert.strictEqual((await rig.put('notes', app_files('Notes'))).status, 201);
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}), {status: 409, body: {error: `Mount in the folder of notes: ${mount} on vps1`, step: 'check', said: []}});
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes']);
});

test('one call at a time has a name: an app being made, one taking a zip, and both names of one being renamed', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const slow = app_files('Slow', [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\n')]);
    function go(folder) {
        fs.writeFileSync(path.join(folder, 'go'), '');
    }
    assert.strictEqual((await rig.put('wiki', app_files('Wiki'), {}, token)).status, 201);
    const making = rig.put('notes', slow, {}, token);
    await rig.until(() => fs.existsSync(path.join(rig.folder_of('notes'), 'begun')), 'notes is being made');
    const refused = {status: 409, body: {error: 'Busy: upload in progress', step: 'check', said: []}};
    for (const asker of [token, undefined]) {
        assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', {title: 'x'}, asker), refused);
        assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/wiki', {name: 'notes'}, asker), refused);
    }
    go(rig.folder_of('notes'));
    assert.strictEqual((await making).status, 201);

    // A next version on its way
    const next = rig.put('notes', slow, {}, token);
    await rig.until(() => (fs.existsSync(path.join(rig.folder_of('notes'), 'begun')) && (fs.existsSync(path.join(rig.folder_of('notes'), 'go')) === false)), 'notes takes its next version');
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token), refused);
    go(rig.folder_of('notes'));
    assert.strictEqual((await next).status, 200);

    // Renamed, and waited for until it answers
    assert.strictEqual((await rig.put('notes', HELD, {}, token)).status, 200);
    const renaming = rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token);
    await rig.until(() => (rig.containers()['serviceman-pad'] !== undefined), 'it starts as pad');
    const busy = {status: 409, body: {error: 'Busy: rename in progress', step: 'check', said: []}};
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/notes', {name: 'board'}, token), busy);
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/pad', {title: 'x'}, token), busy);
    assert.deepStrictEqual(await rig.call('PATCH', '/api/v1/apps/wiki', {name: 'notes'}, token), busy);
    for (const name of ['notes', 'pad']) {
        assert.deepStrictEqual(await rig.put(name, app_files('x'), {}, token), busy);
        assert.strictEqual((await rig.call('PUT', `/api/v1/apps/${name}`, Buffer.from('PK'))).status, 409);
    }
    assert.deepStrictEqual((await rig.call('PUT', '/api/v1/apps/pad/env', {APP_KEY: 'k'}, token)).body.error, 'Busy: rename in progress');
    assert.deepStrictEqual(await rig.call('DELETE', '/api/v1/apps/pad', undefined, token), {status: 409, body: {error: 'Busy: rename in progress'}});
    assert.match((await rig.call('PUT', '/api/v1/services/pad/zip', zip_bytes(app_files('x')))).body.error, /^Busy: renaming to pad$/);
    go(rig.folder_of('pad'));
    assert.strictEqual((await renaming).status, 200);
    assert.deepStrictEqual([await rig.page_of('pad'), rig.app.files_sending.size], [[200, 'Held'], 0]);
});

test('an app that does not start under its new name is back under the old one with all it had, and the answer says what it printed', async function (t) {
    const rig = await app_folder_rig(t, {boards: [{name: 'home', apps: []}]});
    const token = await rig.token_make('an agent');
    const picky = TELLER.slice(1).concat([Object.assign({}, TELLER[0], {name: 'server.js'}), file('bin/run', '#!/bin/sh\nif [ "$(basename "$PWD")" = pad ]; then echo "no licence for pad"; exit 3; fi\nexec node server.js\n', 0o755)]);
    assert.strictEqual((await rig.put('notes', picky, {title: 'My notes'}, token, {APP_KEY: 'k-1'})).status, 201);
    fs.writeFileSync(path.join(rig.folder_of('notes'), 'data', 'notes.txt'), 'what it wrote');
    await config_save(rig, function (json) {
        json.boards[0].apps = ['notes'];
    });
    const before = [rig.config_kept(), rig.tokens_kept()[0].apps, fs.readdirSync(path.dirname(rig.folder_of('notes')))];

    const failed = await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad', title: 'My pad'}, token);
    const {error, ...rest} = failed.body;
    assert.deepStrictEqual([failed.status, rest], [502, {step: 'start', said: ['no licence for pad']}], JSON.stringify(failed.body));
    assert.match(error, /^Start as pad failed, running as notes: exited with code 3 before a response/);
    assert.deepStrictEqual([await rig.page_of('notes'), (await rig.page_of('pad'))[0]], [[200, 'k-1 what it wrote'], 404]);
    assert.deepStrictEqual([rig.config_kept(), rig.tokens_kept()[0].apps, fs.readdirSync(path.dirname(rig.folder_of('notes')))], before);
    assert.deepStrictEqual([Object.keys(rig.containers()), rig.app.files_sending.size, rig.app.service_by_name.notes.state.work], [['serviceman-notes'], 0, null]);

    // One asleep is not started, and learns it at its next start, under the name it was given
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/stop', undefined, token)).status, 202);
    await rig.until(() => (rig.containers()['serviceman-notes'].running === false), 'it is stopped');
    assert.strictEqual((await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token)).status, 200);
    assert.strictEqual((await rig.call('PATCH', '/api/v1/apps/pad', {name: 'notes'}, token)).status, 200);
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'k-1 what it wrote']);
});

test('a rename that stops on its way puts back what it moved, and the app runs as it did', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    assert.strictEqual((await rig.put('notes', app_files('Notes'), {}, token, {APP_KEY: 'k-1'})).status, 201);
    const services = path.dirname(rig.folder_of('notes'));
    const before = [rig.config_kept(), rig.tokens_kept()[0].apps];
    async function is_as_before() {
        assert.deepStrictEqual([rig.config_kept(), rig.tokens_kept()[0].apps, fs.readdirSync(services)], before.concat([['notes']]));
        assert.deepStrictEqual([await rig.page_of('notes'), (await rig.call('GET', '/api/v1/apps', undefined, token)).body.apps.map(v => [v.name, v.env])], [[200, 'Notes'], [['notes', ['APP_KEY']]]]);
        assert.deepStrictEqual([Object.keys(rig.containers()), rig.app.files_sending.size, rig.app.apps_renaming.size], [['serviceman-notes'], 0, 0]);
    }

    // The remote does not let its folder be moved
    fs.chmodSync(services, 0o555);
    const held = await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token);
    fs.chmodSync(services, 0o755);
    assert.deepStrictEqual([held.status, held.body.step, held.body.said], [502, 'rename', []]);
    assert.match(held.body.error, /^Rename to pad failed, running as notes: .*EACCES/);
    await is_as_before();

    // The config cannot be written, its folder moved by then; then what is kept beside the config
    for (const name of ['serviceman.json', 'secrets.json', 'control_tokens.json']) {
        const rename = {sync: fs.renameSync, later: fs.promises.rename};
        let failures = 1;
        function refused(to) {
            return (path.basename(to) === name) && (failures-- > 0);
        }
        const mocks = [t.mock.method(fs, 'renameSync', function (from, to) {
            if (refused(to)) {
                throw new Error('ENOSPC: no space left on device');
            }
            rename.sync(from, to);
        }), t.mock.method(fs.promises, 'rename', (from, to) => (refused(to) ? Promise.reject(new Error('ENOSPC: no space left on device')) : rename.later(from, to)))];
        const failed = await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token);
        for (const mock of mocks) {
            mock.mock.restore();
        }
        assert.deepStrictEqual(failed, {status: 502, body: {error: 'Rename to pad failed, running as notes: ENOSPC: no space left on device', step: 'rename', said: []}}, name);
        await is_as_before();
    }
    assert.strictEqual((await rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'}, token)).status, 200);
    assert.deepStrictEqual(await rig.page_of('pad'), [200, 'Notes']);
});

test('a remote that goes away on the way leaves the app under one name, and the answer says which', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const agent = await rig.machine_start('vps1', {SERVICEMAN_TEST_STOP_MS: '3000'});
    assert.strictEqual((await rig.put('notes', app_files('Notes'))).status, 201);
    const renaming = rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'});
    await rig.until(() => (rig.app.service_by_name.notes.state.hold_promise !== null), 'it is being stopped');
    agent.kill('SIGKILL');
    const failed = await renaming;
    assert.deepStrictEqual([failed.status, failed.body.step], [502, 'stop'], JSON.stringify(failed.body));
    assert.match(failed.body.error, /^Rename to pad failed, notes not running \(.*vps1.*\): /);
    assert.deepStrictEqual([rig.config_kept().services.map(v => v.name), fs.readdirSync(path.dirname(rig.folder_of('notes'))), rig.app.files_sending.size], [['notes'], ['notes'], 0]);

    // Gone once the folder has the new name, there is no way back to the old one: the config and the
    // remote agree all the same
    const back = await rig.machine_start('vps1');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes']);
    assert.strictEqual((await rig.put('notes', HELD)).status, 200);
    const starting = rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'});
    await rig.until(() => (rig.containers()['serviceman-pad'] !== undefined), 'it starts as pad');
    back.kill('SIGKILL');
    const stuck = await starting;
    assert.deepStrictEqual([stuck.status, stuck.body.step], [502, 'start'], JSON.stringify(stuck.body));
    assert.match(stuck.body.error, /^Start as pad failed, now named pad \(.*vps1.*\): /);
    assert.deepStrictEqual([rig.config_kept().services.map(v => v.name), fs.readdirSync(path.dirname(rig.folder_of('notes'))), rig.app.files_sending.size, rig.app.service_by_name.pad.state.work], [['pad'], ['pad'], 0, null]);
    fs.writeFileSync(path.join(rig.folder_of('pad'), 'go'), '');
    await rig.machine_start('vps1');
    await rig.until(async () => ((await rig.page_of('pad'))[1] === 'Held'), 'it runs as pad once its remote is back');
});

test('an app its owner removes while it is being renamed is gone, and the answer says so', async function (t) {
    const rig = await app_folder_rig(t);
    assert.strictEqual((await rig.put('notes', HELD)).status, 201);
    const renaming = rig.call('PATCH', '/api/v1/apps/notes', {name: 'pad'});
    await rig.until(() => (rig.containers()['serviceman-pad'] !== undefined), 'it starts as pad');
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/pad')).status, 200);
    const failed = await renaming;
    assert.deepStrictEqual([failed.status, failed.body.step], [502, 'start'], JSON.stringify(failed.body));
    assert.match(failed.body.error, /^Start as pad failed, notes removed meanwhile: /);
    assert.deepStrictEqual([rig.config_kept().services, rig.app.files_sending.size, rig.app.apps_renaming.size], [[], 0, 0]);
});

// The config as its page saves it, changed in place by `change(json)`; what the save answers
async function config_save(rig, change)
{
    const {text, hash} = (await rig.call('GET', '/api/v1/config')).body;
    const json = JSON.parse(text);
    change(json);
    const saved = await rig.call('POST', '/api/v1/config', {text: JSON.stringify(json), hash});
    assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
    return saved.body;
}
