const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const http = require('http');
const path = require('path');
const test = require('node:test');
const timers = require('timers/promises');
const zip_bytes = require('./fixtures/zip_bytes');

const {app_files, file} = app_folder_rig;

test('a zip of an app folder is a new app on the machine named, answered once it answers; the next zip is its new version, its data/ kept', async function (t) {
    const rig = await app_folder_rig(t, {apps: {domain: 'apps.example.com'}});
    const made = await rig.put('notes', app_files('Notes 1', [
        file('bin/configure', '#!/bin/sh\necho configured > configured.txt\n', 0o644),
        file('bin/build', '#!/bin/sh\ncat configured.txt > built.txt\n', 0o755),
        file('bin/seed', '#!/bin/sh\n', 0o755),
        file('public/page.html', '<p>', 0o640),
        file('data/notes.txt', 'the notes of whoever zipped it'),
        file('data/logs/a.log', 'a line'),
    ]), {title: 'My notes'});
    assert.strictEqual(made.status, 201, JSON.stringify(made.body));
    const {service, bytes, ...answered} = made.body;
    assert.deepStrictEqual(answered, {name: 'notes', made: true, remote: 'vps1', image: 'node:26-alpine', devices: [], address: `http://notes.localhost:${rig.port}/`, tailnet: null, public: 'notes.apps.example.com', boards: [], env: [], files: 5, data_files: 2});
    assert.deepStrictEqual([service.name, service.title, service.phase, service.remotes, service.policy.start], ['notes', 'My notes', 'running', ['vps1'], 'on_demand']);
    assert.ok(bytes > 100);
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes 1']);

    // Its entry is the one the New service form writes for an app folder run in an image
    const folder = rig.folder_of('notes');
    assert.deepStrictEqual(rig.config_kept().services, [{name: 'notes', title: 'My notes', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: folder, publish: {hosts: ['notes.apps.example.com', 'notes.localhost'], port: 8080}, policy: {start: 'on_demand'}}]);

    // Its files, able to run where the zip or serviceman says so; the zip's data/ is not there
    assert.deepStrictEqual(['bin/run', 'bin/configure', 'bin/build', 'bin/seed', 'public/page.html'].map(v => ((fs.statSync(path.join(folder, v)).mode & 0o100) !== 0)), [true, true, true, true, false]);
    assert.strictEqual(fs.readFileSync(path.join(folder, 'built.txt'), 'utf8'), 'configured\n', 'bin/configure ran, then bin/build');
    assert.strictEqual(fs.existsSync(path.join(folder, 'data')), false);

    // The next one: what the app keeps stays, whatever the zip says of the machine's settings
    fs.mkdirSync(path.join(folder, 'data'));
    fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'the app\'s own notes');
    const next = await rig.put('notes', app_files('Notes 2', [file('data/notes.txt', 'a draft')]), {remote: '', image: 'another:1', title: 'Another title', start: 'always'});
    assert.strictEqual(next.status, 200, JSON.stringify(next.body));
    assert.deepStrictEqual([next.body.made, next.body.remote, next.body.image, next.body.files, next.body.data_files, next.body.service.title], [false, 'vps1', 'node:26-alpine', 1, 1, 'My notes']);
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes 2']);
    assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8'), 'the app\'s own notes');
    assert.strictEqual(fs.existsSync(path.join(folder, 'public')), false, 'the new version is its files alone');
    assert.strictEqual(rig.config_kept().services[0].policy.start, 'on_demand', 'the settings of an app that is there are read no more');
    assert.deepStrictEqual(rig.app.log_lines.filter(v => v.includes('[app_folder_put]')).map(v => v.replace(/^.*\] | bytes=.*$/g, '')), ['service=notes made=true remote=vps1 files=5', 'service=notes made=false remote=vps1 files=1']);

    // One always up, and it is given no title: neither is there but where it is said
    const bot = await rig.put('bot', app_files('Bot'), {start: 'always'});
    assert.deepStrictEqual([bot.status, bot.body.service.phase], [201, 'running'], JSON.stringify(bot.body));
    const entry = rig.config_kept().services[1];
    assert.deepStrictEqual([entry.name, entry.policy, entry.title], ['bot', {start: 'always'}, undefined]);
});

test('a call that is wrong is refused before its zip is read, with its step and in words, and leaves nothing', async function (t) {
    const rig = await app_folder_rig(t, {services: [
        {name: 'far', type: 'external', publish: {host: 'far.localhost'}, upstream: '127.0.0.1:1'},
        {name: 'tool', type: 'shell', remote: 'vps1', command: 'sleep 1000', policy: {start: 'on_demand'}, publish: {host: 'tool.localhost', port: 8080}},
        {name: 'away', type: 'shell', remote: 'vps2', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/away', publish: {host: 'away.localhost', port: 8080}},
        {name: 'bare', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/bare', publish: {host: 'bare.localhost', port: 8080}},
    ]});
    assert.strictEqual((await rig.put('notes', app_files('Notes'))).status, 201);
    fs.mkdirSync(rig.folder_of('old'), {recursive: true});
    fs.writeFileSync(path.join(rig.folder_of('old'), '.env'), 'left here');
    const cases = [
        ['Notes', {}, 400, 'Notes: an app\'s name is lowercase letters, digits, - and _'],
        ['shop', {remote: ''}, 400, 'a new app says its machine: ?remote=<machine>&image=<image>'],
        ['shop', {remote: 'vps9'}, 400, 'no machine named "vps9" is in the config'],
        ['shop', {remote: 'vps2'}, 409, 'vps2 is offline'],
        ['shop', {image: ''}, 400, 'a new app says the image it runs in: ?remote=<machine>&image=node:26-alpine'],
        ['shop', {image: '--privileged'}, 400, 'the image is the name of a docker image, node:26-alpine say, not "--privileged"'],
        ['shop', {start: 'now'}, 400, 'start is on_demand or always, not "now"'],
        ['serviceman', {}, 400, 'publish.host: "serviceman.localhost" is the control page hostname'],
        ['old', {}, 409, `${rig.folder_of('old')} on vps1 holds files already, left by an app that was there: give this one another name, or take them away first`],
        ['notes', {remote: 'vps2'}, 409, 'notes runs on vps1, not on vps2: a new version goes where it is'],
        ['far', {}, 409, 'far is something already running, not an app folder'],
        ['tool', {}, 409, 'tool is a program, not an app folder'],
        ['away', {remote: 'vps2'}, 409, 'vps2 is offline'],
        ['bare', {}, 409, 'bare runs on its machine itself, in no image: its new version goes to /api/v1/services/bare/zip'],
    ];
    for (const [name, given, status, error] of cases) {
        assert.deepStrictEqual(await refused_unread(rig, rig.path_of(name, given)), {status, body: {error, step: 'check', said: []}}, `${name} ${JSON.stringify(given)}`);
    }
    const {resources} = rig.app.remote_by_name.vps1.state;
    const {can, docker} = resources;
    resources.docker = null;
    assert.strictEqual((await refused_unread(rig, rig.path_of('shop'))).body.error, 'vps1 has no docker its agent can run: the app runs in a container');
    Object.assign(resources, {docker, can: can.filter(v => (v !== 'tar_put'))});
    assert.strictEqual((await refused_unread(rig, rig.path_of('shop'))).body.error, 'vps1 has an agent from before files come in one tar: its page says how it updates');
    resources.can = can;

    // What is wrong with the zip itself, before anything of it goes to the machine
    assert.deepStrictEqual(await rig.put('shop', [file('index.html', '<p>')]), {status: 400, body: {error: 'shop.zip has no bin/run, at its top or in its one folder: an app folder starts with it.', step: 'check', said: []}});
    assert.deepStrictEqual(await rig.call('PUT', rig.path_of('shop'), Buffer.from('<h1>')), {status: 400, body: {error: 'shop.zip: it is an HTML page, not a zip', step: 'check', said: []}});
    assert.deepStrictEqual(await rig.call('PUT', rig.path_of('shop'), Buffer.alloc(0)), {status: 400, body: {error: 'the body is empty: the zip goes as the body, curl -T notes.zip', step: 'check', said: []}});
    assert.deepStrictEqual(await rig.put('notes', [file('index.html', '<p>')]), {status: 400, body: {error: 'notes.zip has no bin/run, at its top or in its one folder: an app folder starts with it.', step: 'check', said: []}});
    assert.strictEqual((await rig.call('GET', rig.path_of('shop'))).status, 405);
    assert.deepStrictEqual(rig.config_kept().services.map(v => v.name), ['far', 'tool', 'away', 'bare', 'notes']);
    assert.deepStrictEqual(fs.readdirSync(path.dirname(rig.folder_of('notes'))).sort(), ['notes', 'old']);
    assert.strictEqual(fs.readFileSync(path.join(rig.folder_of('old'), '.env'), 'utf8'), 'left here');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes'], 'the app there runs on as it was');
});

// A new app starting would throw away a container of its name with whatever is in it: one of a
// service removed from the config, which docker keeps. One of the app's own folder holds nothing
test('a name whose container another app left on the machine is refused; one left by the same folder is taken', async function (t) {
    const rig = await app_folder_rig(t);
    const db = {name: 'db', type: 'docker', remote: 'vps1', image: 'demo/db', publish: {host: 'db.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service: db})).status, 200);
    assert.strictEqual((await rig.page_of('db'))[0], 200);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/db')).status, 200);
    const container = rig.containers()['serviceman-db'];
    assert.strictEqual(container.running, true, 'docker keeps it');
    assert.deepStrictEqual(await refused_unread(rig, rig.path_of('db')), {status: 409, body: {error: 'a container named serviceman-db is on vps1 already, left by an app that was there: give this one another name, or take it away first', step: 'check', said: []}});
    assert.deepStrictEqual(rig.containers()['serviceman-db'], container);

    // Removed, an app folder leaves its folder and its container, stopped, and the name waits for
    // a person to take the folder away
    assert.strictEqual((await rig.put('notes', app_files('Notes 1'))).status, 201);
    fs.mkdirSync(path.join(rig.folder_of('notes'), 'data'));
    const removed = await rig.call('DELETE', '/api/v1/apps/notes');
    assert.strictEqual(removed.status, 200, JSON.stringify(removed.body));
    assert.deepStrictEqual([rig.config_kept().services, rig.containers()['serviceman-notes'].running, fs.existsSync(path.join(rig.folder_of('notes'), 'data'))], [[], false, true]);
    assert.deepStrictEqual(await refused_unread(rig, rig.path_of('notes')), {status: 409, body: {error: `${rig.folder_of('notes')} on vps1 holds files already, left by an app that was there: give this one another name, or take them away first`, step: 'check', said: []}});
    fs.rmSync(rig.folder_of('notes'), {recursive: true});
    const again = await rig.put('notes', app_files('Notes 2'));
    assert.strictEqual(again.status, 201, JSON.stringify(again.body));
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'Notes 2']);

    assert.deepStrictEqual((await rig.call('DELETE', '/api/v1/apps/nobody')).status, 404);
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service: Object.assign({}, db, {name: 'db2', publish: {host: 'db2.localhost', port: 8080}})})).status, 200);
    assert.deepStrictEqual(await rig.call('DELETE', '/api/v1/apps/db2'), {status: 409, body: {error: 'db2 is no app folder run in an image: it is removed on its page'}});
});

test('a new app that fails says at which step and its last 40 lines, and leaves nothing, always up or not', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const loud = '#!/bin/sh\nfor i in $(seq 1 30); do echo out $i; sleep 0.003; echo err $i >&2; sleep 0.003; done\n';
    const lines = Array.from({length: 60}, (v, i) => `${((i % 2) === 0) ? 'out' : 'err'} ${Math.floor(i/2) + 1}`).slice(-40);
    const quiet = '#!/bin/sh\necho ready\n';
    const ends = [file('bin/configure', quiet), file('bin/run', `${loud}exit 3\n`)];
    const cases = [
        ['configure', 'on_demand', app_files('x', [file('bin/configure', `${loud}exit 4\n`)]), /^shop: bin\/configure failed — err 30$/, lines],
        ['build', 'always', app_files('x', [file('bin/configure', quiet), file('bin/build', '#!/bin/sh\necho building\nexit 5\n')]), /^shop: bin\/build failed — code 5$/, ['ready', 'building']],
        ['start', 'on_demand', ends, /^shop: its program ended \(code 3\) before anything answered/, lines],
        ['start', 'always', ends, /^shop: its program ended \(code 3\) before anything answered/, lines],
        ['start', 'on_demand', [file('bin/run', '#!/bin/sh\nexec no-such-program\n')], /^shop: its program ended \(code 127\) before anything answered.* — the command was not found$/, /no-such-program/],
    ];
    for (const [step, start, files, error, said] of cases) {
        const failed = await rig.put('shop', files, {start}, token);
        assert.deepStrictEqual([failed.status, failed.body.step, Object.keys(failed.body)], [502, step, ['error', 'step', 'said']], JSON.stringify(failed.body));
        assert.match(failed.body.error, error);
        if (said instanceof RegExp) {
            assert.match(failed.body.said.join('\n'), said);
        }
        else if (step === 'start') {
            // docker gives what came on stdout and what came on stderr apart
            assert.deepStrictEqual(failed.body.said.slice().sort(), said.slice().sort(), start);
        }
        else {
            assert.deepStrictEqual(failed.body.said, said, `${step}, ${start}`);
        }
        rig.nothing_left('shop');
    }

    // The name is free: the app mended goes up under it, and is the token's
    const mended = await rig.put('shop', app_files('Shop'), {}, token);
    assert.deepStrictEqual([mended.status, mended.body.public, rig.config_kept().services[0].publish], [201, null, {host: 'shop.localhost', port: 8080}], JSON.stringify(mended.body));
    assert.deepStrictEqual(await rig.page_of('shop'), [200, 'Shop']);
    assert.deepStrictEqual(rig.tokens_kept()[0].apps, ['shop']);
});

test('one that runs and answers nothing is given up on at its start timeout, with what it printed', async function (t) {
    const rig = await app_folder_rig(t, {defaults: {start_timeout: '1s'}});
    const failed = await rig.put('shop', [file('bin/run', '#!/bin/sh\necho listening on the wrong port\nexec sleep 1000\n')]);
    assert.deepStrictEqual([failed.status, failed.body.step, failed.body.said], [502, 'start', ['listening on the wrong port']]);
    assert.match(failed.body.error, /^nothing answered on 127\.0\.0\.1:\d+ — .* — is publish\.port \(8080\) the port it listens on inside\?$/);
    rig.nothing_left('shop');
});

test('a new version that fails says why, the app stays the token\'s, and the next one goes in', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const folder = rig.folder_of('shop');
    assert.strictEqual((await rig.put('shop', app_files('1'), {}, token)).status, 201);

    // Before anything of the app is touched: what is wrong with the zip, a version before it that was
    // cut short, and a folder nothing can be written beside
    const check = await rig.put('shop', [file('index.html', '')], {}, token);
    assert.deepStrictEqual([check.status, check.body.step, check.body.said], [400, 'check', []], JSON.stringify(check.body));
    fs.mkdirSync(`${folder}.old/data`, {recursive: true});
    const left = await rig.put('shop', app_files('2'), {}, token);
    assert.deepStrictEqual([left.status, left.body.step, left.body.said], [409, 'check', []], JSON.stringify(left.body));
    fs.rmSync(`${folder}.old`, {recursive: true});
    fs.chmodSync(path.dirname(folder), 0o500);
    const send = await rig.put('shop', app_files('2'), {}, token);
    fs.chmodSync(path.dirname(folder), 0o700);
    assert.deepStrictEqual([send.status, send.body.step, send.body.said], [502, 'send', []], JSON.stringify(send.body));
    assert.deepStrictEqual(await rig.page_of('shop'), [200, '1'], 'the app runs on as it was');

    // Once it is in place, each in the words of what broke
    const cases = [
        [[file('bin/configure', '#!/bin/sh\necho one\necho two >&2\nexit 4\n')], /bin\/configure failed — two$/],
        [[file('bin/build', '#!/bin/sh\necho no compiler >&2\nexit 5\n')], /bin\/build failed — no compiler$/],
        [[file('bin/build', '#!/bin/sh\nexit 5\n')], /bin\/build failed$/],
    ];
    for (const [more, error] of cases) {
        const failed = await rig.put('shop', app_files('2', more), {}, token);
        assert.strictEqual(failed.status, 502, JSON.stringify(failed.body));
        assert.match(failed.body.error, error);
    }
    const ended = await rig.put('shop', [file('bin/run', '#!/bin/sh\nexit 3\n')], {}, token);
    assert.strictEqual(ended.status, 502);
    assert.match(ended.body.error, /its program ended \(code 3\) before anything answered/);

    const mended = await rig.put('shop', app_files('3'), {}, token);
    assert.deepStrictEqual([mended.status, mended.body.made], [200, false], JSON.stringify(mended.body));
    assert.deepStrictEqual(await rig.page_of('shop'), [200, '3']);
    assert.deepStrictEqual(rig.tokens_kept()[0].apps, ['shop']);

    // What the failure says of itself goes on as it is: the version kept, where one is
    const told = {step: 'start', said: ['a', 'b'], kept: 'old'};
    const app_folder_put = put_over(function () {
        throw Object.assign(new Error('shop: it broke, and the version before is back'), told);
    });
    await assert.rejects(app_folder_put(rig.app, 'shop', {remote: '', image: '', devices: [], title: '', start: '', env: {}}, 'shop.zip', undefined, new AbortController().signal), Object.assign({message: 'shop: it broke, and the version before is back', status: 502}, told));
    assert.strictEqual(rig.app.files_sending.size, 0);
});

// That a program in an image ended is known now where it used to be waited for: the next machine of
// the list is tried as before, and is not taken to have ended there too
test('a program in an image that ends on its way up is told at once, and the next machine it may run on is tried', async function (t) {
    const rig = await app_folder_rig(t, {}, ['vps1', 'vps2']);
    const cwd = path.join(rig.dir, 'both');
    fs.mkdirSync(path.join(cwd, 'bin'), {recursive: true});
    const [program] = app_files('up on the second');
    fs.writeFileSync(path.join(cwd, 'bin', 'serve'), program.bytes, {mode: 0o755});
    fs.writeFileSync(path.join(cwd, 'bin', 'run'), '#!/bin/sh\nif [ -e begun ]; then exec bin/serve; fi\ntouch begun\nsleep 1\nexit 3\n', {mode: 0o755});
    const service = {name: 'both', type: 'shell', remotes: ['vps1', 'vps2'], image: 'node:26-alpine', command: 'bin/run', cwd, publish: {host: 'both.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
    assert.deepStrictEqual(await rig.page_of('both'), [200, 'up on the second']);
    assert.ok(rig.app.log_lines.some(v => /\[service_start_retry\] service=both instance=1 remote=vps1 reason="both: its program ended \(code 3\) before anything answered on /.test(v)));
    const [instance] = rig.app.service_by_name.both.state.instances;
    assert.deepStrictEqual([instance.remote, instance.phase, instance.ended_starting], ['vps2', 'running', null]);
});

test('two calls for one name: one is made, the other is told that one is on its way, and neither spoils the other', async function (t) {
    const rig = await app_folder_rig(t);
    const slow = app_files('The first', [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\n')]);
    const first = rig.put('shop', slow);
    const begun = path.join(rig.folder_of('shop'), 'begun');
    await rig.until(() => fs.existsSync(begun), 'the first is being configured');
    const busy = {error: 'shop is taking another zip now: one goes at a time', step: 'check', said: []};
    assert.deepStrictEqual(await refused_unread(rig, rig.path_of('shop')), {status: 409, body: busy});
    const page = await rig.call('PUT', '/api/v1/apps/shop', zip_bytes([file('index.html', '<p>')]));
    assert.deepStrictEqual([page.status, page.body.error], [409, busy.error], 'nor an app of files under it');
    assert.strictEqual((await rig.call('GET', '/api/v1/apps')).body.apps.length, 0, 'it is no app until it is ready');
    fs.writeFileSync(path.join(rig.folder_of('shop'), 'go'), '');
    assert.strictEqual((await first).status, 201);
    assert.deepStrictEqual(await rig.page_of('shop'), [200, 'The first']);

    // Both past the look before the zip, the name goes to one of them
    const both = [rig.put('wiki', slow), rig.put('wiki', slow)];
    const over = await Promise.race(both);
    assert.deepStrictEqual([over.status, over.body], [409, Object.assign({}, busy, {error: 'wiki is taking another zip now: one goes at a time'})]);
    await rig.until(() => fs.existsSync(path.join(rig.folder_of('wiki'), 'begun')), 'the other is being configured');
    fs.writeFileSync(path.join(rig.folder_of('wiki'), 'go'), '');
    assert.deepStrictEqual((await Promise.all(both)).map(v => v.status).sort(), [201, 409]);
    assert.deepStrictEqual(await rig.page_of('wiki'), [200, 'The first']);

    // As it takes its new version it is not removed from under it
    fs.rmSync(begun);
    const next = rig.put('shop', slow);
    await rig.until(() => fs.existsSync(begun), 'the new version is being configured');
    assert.deepStrictEqual(await rig.call('DELETE', '/api/v1/apps/shop'), {status: 409, body: {error: 'shop is taking a zip now: remove it when that is over'}});
    fs.writeFileSync(path.join(rig.folder_of('shop'), 'go'), '');
    assert.strictEqual((await next).status, 200);

    // A service the owner makes under the name meanwhile keeps it, and is left as it is
    const late = rig.put('mine', slow);
    await rig.until(() => fs.existsSync(path.join(rig.folder_of('mine'), 'begun')), 'it is being configured');
    const owners = {name: 'mine', type: 'docker', remote: 'vps1', image: 'demo/mine', publish: {host: 'mine.localhost', port: 8080}, policy: {start: 'always'}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service: owners})).status, 200);
    await rig.until(() => (rig.app.service_by_name.mine.state.instances[0].phase === 'running'), 'the owner\'s is up');
    fs.writeFileSync(path.join(rig.folder_of('mine'), 'go'), '');
    const failed = await late;
    assert.deepStrictEqual([failed.status, failed.body.error, failed.body.step], [409, 'mine is taken: pick another name for the app', 'check']);
    assert.deepStrictEqual(rig.config_kept().services.at(-1), owners);
    assert.match((await rig.page_of('mine'))[1], /hello from serviceman-mine/);
    assert.strictEqual(fs.existsSync(rig.folder_of('mine')), false, 'its own files are gone');
});

test('a sender that hangs up before the app is started leaves nothing; from its start on the app goes up without it', async function (t) {
    const rig = await app_folder_rig(t);
    const token = await rig.token_make('an agent');
    const heavy = [];
    for (let i = 0; i < 2000; i++) {
        heavy.push({name: `files/${i % 50}/${i}.bin`, bytes: crypto.randomBytes(20000), mode: 0o644});
    }
    const zip = zip_bytes(app_files('Heavy', heavy));
    const folder = rig.folder_of('shop');

    // Halfway through the zip
    const body = sender_of(rig, 'shop', token);
    body.write(zip.subarray(0, 1000000));
    await rig.until(() => (rig.app.control_token_live.size === 1), 'the zip is on its way');
    body.destroy();
    await rig.until(() => (rig.app.control_token_live.size === 0), 'it is over');
    rig.nothing_left('shop');

    // As its files go to the machine
    const send = sender_of(rig, 'shop', token);
    send.end(zip);
    await rig.until(() => fs.existsSync(path.join(folder, 'files', '7')), 'its files are on their way');
    send.destroy();
    await rig.until(() => (rig.app.files_sending.size === 0), 'it is over');
    rig.nothing_left('shop');
    assert.ok(rig.app.log_lines.some(v => /\[control_error\] service=shop step=send reason="the sender hung up before shop was started"/.test(v)));

    // As bin/configure runs, which is heard to its end, and bin/build is not begun
    const configure = sender_of(rig, 'shop', token);
    configure.end(zip_bytes(app_files('Shop', [file('bin/configure', '#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\n'), file('bin/build', '#!/bin/sh\n')])));
    await rig.until(() => fs.existsSync(path.join(folder, 'begun')), 'it is being configured');
    configure.destroy();
    await timers.setTimeout(100);
    fs.writeFileSync(path.join(folder, 'go'), '');
    await rig.until(() => (rig.app.files_sending.size === 0), 'it is over');
    rig.nothing_left('shop');
    assert.ok(rig.app.log_lines.some(v => /\[control_error\] service=shop step=build reason="the sender hung up before shop was started"/.test(v)));

    // As it starts
    const start = sender_of(rig, 'shop', token);
    start.end(zip_bytes([file('bin/run', `#!/bin/sh\ntouch begun\nwhile [ ! -e go ]; do sleep 0.02; done\nexec ${process.execPath} -e "${'require(\'http\').createServer((req, res) => res.end(\'Shop\')).listen(Number(process.env.PORT))'}"\n`)]));
    await rig.until(() => fs.existsSync(path.join(folder, 'begun')), 'it is being started');
    start.destroy();
    fs.writeFileSync(path.join(folder, 'go'), '');
    await rig.until(() => (rig.app.files_sending.size === 0), 'it is over');
    assert.deepStrictEqual(await rig.page_of('shop'), [200, 'Shop']);
    assert.deepStrictEqual([rig.config_kept().services.map(v => v.name), rig.tokens_kept()[0].apps], [['shop'], ['shop']]);
});

test('a machine that goes in the middle fails the step it was at, says what stays there, and leaves the config as it was', async function (t) {
    const rig = await app_folder_rig(t, {}, []);
    const token = await rig.token_make('an agent');

    // Over once the folder of the test is gone, whoever started it gone before
    const slow = '#!/bin/sh\ntouch begun\nwhile [ -e begun ]; do sleep 0.1; done\n';
    const cases = [
        ['configure', app_files('x', [file('bin/configure', slow)]), ''],
        ['start', [file('bin/run', slow)], ', its container on vps1'],
    ];
    for (const [step, files, container] of cases) {
        const agent = await rig.machine_start('vps1');
        const failing = rig.put(step, files, {start: 'always'}, token);
        const folder = rig.folder_of(step);
        await rig.until(() => fs.existsSync(path.join(folder, 'begun')), `it is at ${step}`);
        agent.kill('SIGKILL');
        const failed = await failing;
        assert.deepStrictEqual([failed.status, failed.body.step], [502, step], JSON.stringify(failed.body));
        const left = ` — left behind, since it could not be taken away: ${(container === '') ? '' : 'its container on vps1, '}${folder} on vps1`;
        assert.ok(failed.body.error.endsWith(left), failed.body.error);
        assert.deepStrictEqual([rig.config_kept().services, rig.app.services, rig.tokens_kept()[0].apps || [], Array.from(rig.app.files_sending)], [[], [], [], []]);
    }

    // Back, it holds what was left, and the next app of the name is told so
    await rig.machine_start('vps1');
    const next = await rig.put('configure', app_files('x'), {}, token);
    assert.deepStrictEqual([next.status, next.body.error.includes('holds files already, left by an app that was there')], [409, true]);
});

// A request whose body never comes, and the answer it gets all the same: what is wrong with it is
// said before the zip is read
function refused_unread(rig, asked, token = fetch_host.OWNER_TOKEN)
{
    return new Promise(function (resolve, reject) {
        const req = http.request({host: '127.0.0.1', port: rig.control, method: 'PUT', path: asked, agent: false, headers: {'authorization': `Bearer ${token}`, 'content-length': 1000000}}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', function () {
                req.destroy();
                resolve({status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8'))});
            });
        });
        req.on('error', reject);
        req.write('PK');
    });
}

// app_folder_put with another service_zip_replace under it
function put_over(service_zip_replace)
{
    const [put, replace] = ['app_folder_put', 'service_zip_replace'].map(v => require.resolve(`../src/main/src/helpers/${v}`));
    const before = require.cache[replace].exports;
    require.cache[replace].exports = service_zip_replace;
    delete require.cache[put];
    try {
        return require(put);
    }
    finally {
        require.cache[replace].exports = before;
        delete require.cache[put];
    }
}

// A sender of an app, to be hung up on the way
function sender_of(rig, name, token)
{
    const out = http.request({host: '127.0.0.1', port: rig.control, method: 'PUT', path: rig.path_of(name), agent: false, headers: {authorization: `Bearer ${token}`}});
    out.on('error', function () {
        // It is the one that hung up
    });
    return out;
}
