const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const http = require('http');
const path = require('path');
const story_rig = require('./stories/story_rig');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');

const TOKEN = crypto.randomBytes(16).toString('hex');
// The line the New service form gives an app folder
const SETUP_LINE = 'if [ -e bin/configure ]; then bin/configure; fi && if [ -e bin/build ]; then bin/build; fi';
// 45 lines on both streams, in one order
const PRINTS_45 = 'for i in $(seq 1 44); do if [ $((i % 2)) = 0 ]; then echo "line $i"; else echo "line $i" >&2; fi; sleep 0.01; done; echo "line 45 is the last" >&2';

// The version before is back whole: its files, what its bin/configure made and data/ in them, and
// it runs; the one that failed waits beside it, to be looked at or put right
test('a new version whose bin/configure fails gives way to the one before, which runs again with its data/', async function (t) {
    const world = await world_start(t, {lifecycle: {install: SETUP_LINE}}, {'bin/configure': '#!/bin/sh\necho configured | tee -a times.txt > configured.txt\n'});
    const {rig, folder} = world;
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');

    const sent = await zip_put(world, version('v2', {'bin/configure': `#!/bin/sh\n${PRINTS_45}\nexit 1\n`, 'data/notes.txt': 'the zip\'s own'}));
    assert.strictEqual(sent.status, 502);
    assert.match(sent.body.error, /^the new version of notes failed, and the version before is back and runs: the install line failed — /);
    assert.deepStrictEqual([sent.body.kept, sent.body.step, sent.body.said.length], ['old', 'configure', 40]);
    assert.deepStrictEqual([sent.body.said[0], sent.body.said[39]], ['line 6', 'line 45 is the last'], 'its last lines, both streams in the order they came');

    assert.strictEqual(await visit(world), 'v1 configured, data: hers', 'nothing of it is missing');
    assert.strictEqual(fs.readFileSync(path.join(folder, 'times.txt'), 'utf8'), 'configured\n', 'and it is not set up again');
    assert.strictEqual(fs.existsSync(`${folder}.old`), false);
    assert.deepStrictEqual(fs.readdirSync(`${folder}.new`).sort(), ['bin', 'server.js'], 'the files that failed are beside it');
    const service = await service_of(rig);
    assert.deepStrictEqual([service.phase, service.error, service.gave_up, service.doing], ['running', null, false, null]);
    assert.ok(rig.lines.some(v => /\[service_replace_back\] service=notes step=configure reason=/.test(v)));

    // The same files, put right on the machine, are tried again as they lie there
    fs.writeFileSync(path.join(`${folder}.new`, 'bin', 'configure'), '#!/bin/sh\necho configured > configured.txt\n');
    const again = await rig.call('POST', '/api/v1/services/notes/replace');
    assert.strictEqual(again.status, 200, JSON.stringify(again.body));
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
    assert.deepStrictEqual([fs.existsSync(`${folder}.new`), fs.existsSync(`${folder}.old`)], [false, false]);
});

// A step is said by its name, and with its own lines alone
test('a new version whose bin/build fails says so, by both calls', async function (t) {
    const world = await world_start(t, {lifecycle: {install: 'bin/configure'}});
    const {rig} = world;
    const files = version('v2', {'bin/configure': '#!/bin/sh\necho "configure is done"\n', 'bin/build': '#!/bin/sh\necho "building"\necho "v2 does not build" >&2\nexit 1\n'});
    const wanted = {error: 'the new version of notes failed, and the version before is back and runs: bin/build failed — v2 does not build', kept: 'old', step: 'build', said: ['building', 'v2 does not build']};
    const sent = await zip_put(world, files);
    assert.deepStrictEqual([sent.status, sent.body], [502, wanted]);
    const posted = await rig.call('POST', '/api/v1/services/notes/replace');
    assert.deepStrictEqual([posted.status, posted.body], [502, wanted], 'the same files again');
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');

    // The form's line runs bin/build alone where there is no bin/configure
    const form = await world_start(t, {lifecycle: {install: SETUP_LINE}});
    const built = await zip_put(form, Object.assign(version('v2', {'bin/build': '#!/bin/sh\nexit 1\n'}), {'bin/configure': undefined}));
    assert.deepStrictEqual([built.status, built.body.kept, built.body.step, built.body.said], [502, 'old', 'build', []], JSON.stringify(built.body));

    // Refused before the app is stopped, there is nothing to say of a version
    const refused = await zip_put(form, {'readme.txt': 'no app'});
    assert.deepStrictEqual([refused.status, Object.keys(refused.body)], [400, ['error']]);
});

// data may be a link to a folder on another disk. While that disk is away the link leads nowhere,
// and it is the app's data/ all the same: left behind with the old folder, it would be gone
test('a data that is a link goes along with the app, also while the disk it leads to is away', async function (t) {
    const world = await world_start(t, {lifecycle: {install: SETUP_LINE}});
    const {rig, folder} = world;
    const disk = path.join(rig.dir, 'disk');
    fs.renameSync(path.join(folder, 'data'), disk);
    fs.symlinkSync(disk, path.join(folder, 'data'));
    fs.renameSync(disk, `${disk}.away`);

    const failed = await zip_put(world, version('v2', {'bin/configure': '#!/bin/sh\nexit 1\n'}));
    assert.deepStrictEqual([failed.status, failed.body.kept], [502, 'old'], JSON.stringify(failed.body));
    assert.strictEqual(await visit(world), 'v1 configured, data: none');
    assert.strictEqual(fs.readlinkSync(path.join(folder, 'data')), disk, 'back with the version before');

    // A link of the new files' own is a data/ they brought: left out, as any is
    fs.rmSync(`${folder}.new`, {recursive: true});
    version_write(`${folder}.new`, version('v3'));
    fs.symlinkSync('nowhere', path.join(`${folder}.new`, 'data'));
    const replaced = await rig.call('POST', '/api/v1/services/notes/replace');
    assert.deepStrictEqual([replaced.status, replaced.body.data_dropped], [200, true], JSON.stringify(replaced.body));
    assert.strictEqual(fs.readlinkSync(path.join(folder, 'data')), disk, 'over to the new version');
    fs.renameSync(`${disk}.away`, disk);
    assert.strictEqual(await visit(world), 'v3 configured, data: hers');
});

// The same of the whole folder: what it holds cannot be seen, so nothing is put in its place
test('an app whose whole folder is a link to a disk that is away takes no new version', async function (t) {
    const world = await world_start(t, {lifecycle: {install: SETUP_LINE}});
    const {rig, folder} = world;
    const disk = path.join(rig.dir, 'disk');
    fs.renameSync(folder, `${disk}.away`);
    fs.symlinkSync(disk, folder);

    const sent = await zip_put(world, version('v2'));
    assert.deepStrictEqual([sent.status, sent.body.kept], [502, null], JSON.stringify(sent.body));
    assert.match(sent.body.error, /ENOENT/);
    assert.strictEqual(fs.readlinkSync(folder), disk);
    fs.renameSync(`${disk}.away`, disk);
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');
});

// It runs, and nothing answers on its port: it is ended before its folder is taken from under it
test('a new version that never answers is stopped, and the one before runs again', async function (t) {
    const world = await world_start(t, {policy: {start_timeout: '5s'}});
    const {rig, folder} = world;
    const pid_file = path.join(rig.dir, 'v2.pid');
    const run = `#!/bin/sh\necho $$ > ${pid_file}\necho "changed by v2" > data/notes.txt\necho "v2 listens nowhere"\necho "and waits" >&2\nexec sleep 300\n`;
    const sent = await zip_put(world, version('v2', {'bin/run': run}));
    assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step], [502, 'old', 'start'], JSON.stringify(sent.body));
    assert.match(sent.body.error, /^the new version of notes failed, and the version before is back and runs: nothing answered on 127\.0\.0\.1:\d+ — /);
    assert.deepStrictEqual(sent.body.said, ['v2 listens nowhere', 'and waits'], 'what it printed, and no word of serviceman\'s');
    assert.strictEqual(fs.existsSync(`/proc/${fs.readFileSync(pid_file, 'utf8').trim()}`), false, 'it runs no more');
    assert.strictEqual(await visit(world), 'v1 configured, data: changed by v2\n', 'data/ is one folder, and what v2 wrote there stays');
    assert.deepStrictEqual([fs.existsSync(`${folder}.old`), fs.existsSync(`${folder}.new`), fs.existsSync(path.join(`${folder}.new`, 'data'))], [false, true, false]);
});

// A restart policy waits to start what ended, and must not start it where the old version is
test('a new version whose program ends on its way up gives way at once, and its restart never comes', async function (t) {
    const world = await world_start(t, {policy: {restart: 'always', start_tries: 1}});
    const {rig} = world;
    const story = path.join(rig.dir, 'story.txt');
    const sent = await zip_put(world, version('v2', {'bin/run': `#!/bin/sh\necho "run v2" >> ${story}\n${PRINTS_45}\nexit 3\n`}));
    assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step], [502, 'old', 'start'], JSON.stringify(sent.body));
    assert.match(sent.body.error, /and runs: its program ended \(code 3\) before anything answered on /);
    assert.deepStrictEqual([sent.body.said.length, sent.body.said[39]], [40, 'line 45 is the last']);
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');

    // Its next start would have come a second after it ended
    const pid = await pid_of(world);
    await rig.until(async () => (await service_of(rig)).uptime_ms > 2500, 'v1 is up for longer than the restart waits');
    assert.strictEqual(await pid_of(world), pid);
    assert.strictEqual(fs.readFileSync(story, 'utf8'), 'run v2\n');
});

// Nobody meets a version that is not set up: who comes meanwhile waits, and gets the one before
test('a visitor who comes while a new version fails to be set up gets the version before, and a sender who hangs up changes nothing', async function (t) {
    const world = await world_start(t, {lifecycle: {install: SETUP_LINE}});
    const {rig, folder} = world;
    const go_on = path.join(rig.dir, 'go-on');
    const story = path.join(rig.dir, 'story.txt');
    const sending = zip_send(world, version('v2', {
        'bin/configure': `#!/bin/sh\necho begun > ${story}\nwhile [ ! -e ${go_on} ]; do sleep 0.05; done\nexit 1\n`,
        'bin/run': `#!/bin/sh\necho "run v2" >> ${story}\nexit 1\n`,
    }));
    await rig.until(() => fs.existsSync(story), 'v2 is being set up');
    const visiting = visit(world);
    sending.destroy();
    fs.writeFileSync(go_on, '');
    assert.strictEqual(await visiting, 'v1 configured, data: hers');
    await rig.until(() => rig.lines.some(v => /\[service_zip_end_error\]/.test(v)), 'it goes to its end');
    assert.strictEqual(fs.readFileSync(story, 'utf8'), 'begun\n', 'v2 never ran');
    assert.deepStrictEqual([fs.existsSync(`${folder}.old`), (await service_of(rig)).phase], [false, 'running']);
});

// Removed on the page while its new version is starting: its folder is the old one again, and
// nobody asked for it to run
test('a service removed while its new version starts has its folder back, and is not started', async function (t) {
    const world = await world_start(t);
    const {rig, folder} = world;
    const story = path.join(rig.dir, 'story.txt');
    const sending = zip_put(world, version('v2', {'bin/run': `#!/bin/sh\necho $$ > ${story}\nexec sleep 300\n`}));
    await rig.until(() => fs.existsSync(story) && (fs.readFileSync(story, 'utf8') !== ''), 'v2 is starting');
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/notes')).status, 200);
    const sent = await sending;
    assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step], [502, null, 'start'], JSON.stringify(sent.body));
    assert.match(sent.body.error, /the version before is back in its folder but did not start \(it is not in the config any more\): /);
    assert.match(fs.readFileSync(path.join(folder, 'server.js'), 'utf8'), /'v1 '/);
    assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8'), 'hers');
    assert.strictEqual(fs.existsSync(`/proc/${fs.readFileSync(story, 'utf8').trim()}`), false, 'v2 runs no more');
    assert.strictEqual(fs.existsSync(`${folder}.old`), false);
});

// The files of the next version, sent beside the folder while this one is still starting, stand
// where the way back would put the files of this one
test('a version sent while the one before it fails to start is not lost on the way back', async function (t) {
    const world = await world_start(t, {policy: {start_timeout: '5s'}});
    const {rig, folder} = world;
    const story = path.join(rig.dir, 'story.txt');
    version_write(`${folder}.new`, version('v2', {'bin/run': `#!/bin/sh\necho begun > ${story}\nexec sleep 300\n`}));
    const replacing = rig.call('POST', '/api/v1/services/notes/replace');
    await rig.until(() => fs.existsSync(story), 'v2 is starting');
    version_write(`${folder}.new`, version('v3'));
    const replaced = await replacing;
    assert.deepStrictEqual([replaced.status, replaced.body.kept], [502, 'old'], JSON.stringify(replaced.body));
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/replace')).status, 200);
    assert.strictEqual(await visit(world), 'v3 configured, data: hers');
});

// What stands in the way back is a data/ where the old one was, made here by the new version. Both
// reasons are told, and nothing starts a folder that is neither version.
test('a way back that fails says both reasons, starts nothing, and is told from a finished swap', async function (t) {
    const world = await world_start(t, {lifecycle: {install: SETUP_LINE}});
    const {rig, folder} = world;
    const story = path.join(rig.dir, 'story.txt');
    const sent = await zip_put(world, version('v2', {
        'bin/configure': '#!/bin/sh\nmkdir ../notes.old/data\necho "v2 cannot be set up" >&2\nexit 1\n',
        'bin/run': `#!/bin/sh\necho "run v2" >> ${story}\nexit 1\n`,
    }));
    const wanted = `the new version of notes failed, and the version before could not be put back from ${folder}.old (remote laptop: data is there already): the install line failed — v2 cannot be set up`;
    assert.deepStrictEqual([sent.status, sent.body], [502, {error: wanted, kept: null, step: 'configure', said: ['v2 cannot be set up']}]);
    const service = await service_of(rig);
    assert.deepStrictEqual([service.phase, service.gave_up, service.error], ['stopped', true, wanted]);
    const visited = await rig.visit('notes.localhost', '/');
    assert.deepStrictEqual([visited.status, visited.body.includes('could not be put back')], [502, true]);
    assert.strictEqual(fs.existsSync(story), false, 'v2 is not started, by a visitor either');
    assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8'), 'hers');

    // The old version may be all there is of the app: the next one does not take its place
    const next = await zip_put(world, version('v3'));
    assert.deepStrictEqual([next.status, next.body], [409, {error: `${folder}.old is left from a replacement that did not finish: look in it, and remove it once nothing in it is needed`}]);
    assert.ok(fs.existsSync(path.join(`${folder}.old`, 'server.js')));
});

// It was falling over already, which is why a new one was sent. The new one takes its time to end:
// serviceman has said by then that it waits, and those words are no lines of the program's
test('a version before that does not start either is back in its folder, and both reasons are told', async function (t) {
    const world = await world_start(t, {}, {'bin/run': '#!/bin/sh\necho "v1 is broken" >&2\nexit 1\n'});
    const {rig, folder} = world;
    const sent = await zip_put(world, version('v2', {'bin/run': '#!/bin/sh\necho "v2 is broken too" >&2\nsleep 4\nexit 2\n'}));
    assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step, sent.body.said], [502, null, 'start', ['v2 is broken too']], JSON.stringify(sent.body));
    assert.match(sent.body.error, /^the new version of notes failed, and the version before is back in its folder but did not start \(its program ended \(code 1\) before .*\): its program ended \(code 2\) before /);
    assert.match(fs.readFileSync(path.join(folder, 'bin', 'run'), 'utf8'), /v1 is broken/);
    assert.deepStrictEqual([fs.existsSync(`${folder}.old`), fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8')], [false, 'hers']);
    assert.match((await service_of(rig)).error, /its program ended \(code 1\)/, 'its page says what is true of the one in place');
});

// The new files' folder takes no data/ in: nothing may be written there
test('folders that cannot change places are put back as they were, and the app runs again', {skip: process.getuid() === 0}, async function (t) {
    const world = await world_start(t);
    const {rig, folder} = world;
    version_write(`${folder}.new`, version('v2'));
    fs.chmodSync(`${folder}.new`, 0o555);
    const replaced = await rig.call('POST', '/api/v1/services/notes/replace');
    fs.chmodSync(`${folder}.new`, 0o755);
    assert.deepStrictEqual([replaced.status, replaced.body], [502, {error: `the new version of notes could not be put in its place, and the version before is back and runs: remote laptop: EACCES: permission denied, rename '${folder}.old/data' -> '${folder}/data'`, kept: 'old', step: 'send', said: []}]);
    assert.strictEqual((await service_of(rig)).phase, 'running');
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');
    assert.deepStrictEqual([fs.existsSync(`${folder}.old`), fs.existsSync(path.join(`${folder}.new`, 'server.js'))], [false, true]);
});

// serviceman is stopped in the middle, and <folder>.old is there for the next version to find: what
// it holds says whether the swap was finished
test('a <folder>.old left behind goes when it is the version kept before, and stays when a swap was cut short', async function (t) {
    const world = await world_start(t, {lifecycle: {install: SETUP_LINE}});
    const {rig, folder} = world;
    const old = `${folder}.old`;
    const story = path.join(rig.dir, 'story.txt');
    zip_send(world, version('v2', {'bin/configure': `#!/bin/sh\necho begun > ${story}\necho configured > configured.txt\nsleep 1\n`}));
    await rig.until(() => fs.existsSync(story), 'v2 is being set up');
    await rig.serviceman_stop();
    assert.deepStrictEqual(fs.readdirSync(old).includes('data'), false);
    await rig.serviceman_start();
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'the laptop dials in again');
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
    assert.ok(fs.existsSync(path.join(old, 'server.js')), 'v1 is still kept');
    const third = await zip_put(world, version('v3'));
    assert.strictEqual(third.status, 200, JSON.stringify(third.body));
    assert.strictEqual(await visit(world), 'v3 configured, data: hers');
    assert.strictEqual(fs.existsSync(old), false);

    // Cut short before data/ was moved: it is the app's own, whatever has made another since
    const pid = await pid_of(world);
    const refused = {error: `${old} is left from a replacement that did not finish: look in it, and remove it once nothing in it is needed`};
    version_write(old, version('v1', {'data/notes.txt': 'the real ones'}));
    const with_both = await zip_put(world, version('v4'));
    assert.deepStrictEqual([with_both.status, with_both.body], [409, refused]);
    fs.renameSync(path.join(folder, 'data'), path.join(rig.dir, 'data-aside'));
    const with_one = await zip_put(world, version('v4'));
    assert.deepStrictEqual([with_one.status, with_one.body], [409, refused]);
    assert.strictEqual(fs.readFileSync(path.join(old, 'data', 'notes.txt'), 'utf8'), 'the real ones');
    assert.strictEqual(await pid_of(world), pid, 'nothing was stopped');

    // And before the new folder was in place: the one set aside is all there is, data/ or none
    fs.rmSync(path.join(old, 'data'), {recursive: true});
    fs.renameSync(folder, path.join(rig.dir, 'folder-aside'));
    const with_none = await zip_put(world, version('v4'));
    assert.deepStrictEqual([with_none.status, with_none.body], [409, refused]);
    assert.ok(fs.existsSync(path.join(old, 'server.js')));
    fs.renameSync(path.join(rig.dir, 'folder-aside'), folder);
});

// A folder the agent's user may not empty, as a container that ran as root leaves one. Root may.
test('a version before that cannot be removed is no failure of the new one, and the next one is told', {skip: process.getuid() === 0}, async function (t) {
    const world = await world_start(t);
    const {rig, folder} = world;
    const old = `${folder}.old`;
    fs.mkdirSync(path.join(folder, 'cache'));
    fs.writeFileSync(path.join(folder, 'cache', 'blob'), '');
    fs.chmodSync(path.join(folder, 'cache'), 0o500);
    try {
        const sent = await zip_put(world, version('v2'));
        assert.strictEqual(sent.status, 200, JSON.stringify(sent.body));
        assert.strictEqual(await visit(world), 'v2 configured, data: hers');
        assert.ok(rig.lines.some(v => v.includes(`[service_replace_old_error] service=notes folder=${old} reason=`)), rig.lines.filter(v => /replace/.test(v)).join('\n'));
        const next = await zip_put(world, version('v3'));
        assert.strictEqual(next.status, 409);
        assert.match(next.body.error, /\/notes\.old, the version kept before, cannot be removed: .*EACCES.*\. Remove it on laptop, then send the new version again$/);
        assert.strictEqual(await visit(world), 'v2 configured, data: hers', 'nothing was stopped');
    }
    finally {
        fs.chmodSync(path.join(fs.existsSync(path.join(old, 'cache')) ? old : folder, 'cache'), 0o700);
    }
});

// compose reads its file before it does anything, `stop` too: with a fault in it, nothing the new
// version left could be stopped by it, and the old one would never be back
test('a docker folder whose new compose file has a fault in it runs the version before again', async function (t) {
    const world = await docker_world_start(t);
    const {rig, folder} = world;
    const sent = await zip_put(world, {'compose.yaml': compose_of('web', 'demo/blog:2').replace('services:', 'servces:')});
    assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step], [502, 'old', 'start'], JSON.stringify(sent.body));
    assert.match(sent.body.error, /and runs: docker compose up -d in .* failed: validating .*additional properties 'servces' not allowed$/);
    assert.ok(sent.body.said.some(v => /'servces' not allowed/.test(v)), JSON.stringify(sent.body.said));
    assert.strictEqual((await rig.visit('notes.localhost', '/')).status, 200);
    assert.match(fs.readFileSync(path.join(folder, 'compose.yaml'), 'utf8'), /demo\/blog:1/);
    assert.deepStrictEqual(containers(), [['notes-web-1', 'demo/blog:1', true]]);
    assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8'), 'hers');

    // One edited into the folder by hand is stopped all the same: what runs there is found by it
    fs.writeFileSync(path.join(folder, 'compose.yaml'), 'servces:\n');
    await rig.call('POST', '/api/v1/services/notes/stop');
    await rig.until(async () => (await service_of(rig)).phase === 'stopped', 'it is stopped');
    assert.deepStrictEqual(containers(), [['notes-web-1', 'demo/blog:1', false]]);
});

// What only the new compose file ran would stay there, stopped, and docker may start it again when
// the machine does
test('what a docker folder ran from its new version alone is taken down, and the version before is up again', async function (t) {
    const world = await docker_world_start(t);
    const {rig, folder} = world;
    const sent = await zip_put(world, {'compose.yaml': compose_of('worker', 'demo/worker:1').replace(/ {4}ports:\n.*\n/, '')});
    assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step], [502, 'old', 'start'], JSON.stringify(sent.body));
    assert.match(sent.body.error, /runs no container that publishes port 8080/);
    assert.ok(sent.body.said.includes('worker-1  | the inside of notes-worker-1 says hello'), JSON.stringify(sent.body.said));
    assert.deepStrictEqual(containers(), [['notes-web-1', 'demo/blog:1', true]]);
    assert.ok(docker_state().commands.some(v => /logs --tail 40 --since \d+ms$/.test(v)), 'asked for the lines of this start, not of the runs before it');
    const asked = docker_state().commands.filter(v => / (up|stop) /.test(v)).map(v => v.replace(`compose --project-directory ${folder} `, ''));
    assert.deepStrictEqual(asked, ['up -d', 'stop --timeout 10', 'up -d', 'stop --timeout 10', 'up --no-start --remove-orphans', 'up -d']);
    assert.strictEqual((await rig.visit('notes.localhost', '/')).status, 200);
});

// serviceman with a laptop, and v1 of an app folder there, run once and running: data/notes.txt
// says "hers"
//
//     more    what its entry in the config has beside
//     files   what v1 has in place of its own files (version)
async function world_start(t, more, files)
{
    const {rig, json, folder} = await machine_start(t);
    version_write(folder, version('v1', Object.assign({'data/notes.txt': 'hers'}, files)));
    const service = Object.assign({name: 'notes', type: 'shell', remote: 'laptop', cwd: folder, command: 'bin/run', publish: {host: 'notes.localhost', port: await free_port()}}, more);
    if (service.lifecycle === undefined) {
        // Set up by hand, once
        fs.writeFileSync(path.join(folder, 'configured.txt'), '');
    }
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
    json.services.push(service);
    await rig.visit('notes.localhost', '/');
    return {rig, folder};
}

// The same of a docker service kept as a folder, its container published on 8080
async function docker_world_start(t)
{
    const {rig, folder} = await machine_start(t);
    version_write(folder, {'compose.yaml': compose_of('web', 'demo/blog:1'), 'data/notes.txt': 'hers'});
    const service = {name: 'notes', type: 'docker', remote: 'laptop', cwd: folder, publish: {host: 'notes.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
    assert.strictEqual((await rig.visit('notes.localhost', '/')).status, 200);
    return {rig, folder};
}

// json is the config the rig starts serviceman on, again too
async function machine_start(t)
{
    const json = {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'laptop', token: TOKEN}],
        services: [],
    };
    const rig = await story_rig(t, json);
    const machine = rig.machine_start({token: TOKEN});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'the laptop dials in');
    return {rig, json, folder: path.join(machine.dir, 'services', 'notes')};
}

// The files of one version of the app, {path: text}: set up it says so, and it answers with its
// name and with what data/ holds; `files` in place of its own
function version(name, files)
{
    return Object.assign({
        'bin/configure': '#!/bin/sh\necho configured > configured.txt\n',
        'bin/run': `#!/bin/sh\nexec ${process.execPath} server.js\n`,
        'server.js': `
            const fs = require('fs');
            require('http').createServer(function (req, res) {
                const configured = fs.existsSync('configured.txt') ? 'configured' : 'not configured';
                const data = fs.existsSync('data/notes.txt') ? fs.readFileSync('data/notes.txt', 'utf8') : 'none';
                res.end((req.url === '/pid') ? String(process.pid) : '${name} ' + configured + ', data: ' + data);
            }).listen(Number(process.env.PORT), '127.0.0.1');
        `,
    }, files);
}

function compose_of(service, image)
{
    return `services:\n  ${service}:\n    image: ${image}\n    ports:\n      - "127.0.0.1::8080"\n    volumes:\n      - ./data:/data\n`;
}

function version_write(folder, files)
{
    for (const [name, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(folder, name)), {recursive: true});
        fs.writeFileSync(path.join(folder, name), text, {mode: name.startsWith('bin/') ? 0o755 : 0o644});
    }
}

// A version sent as a script sends it, and the answer read back
async function zip_put(world, files)
{
    const answer = await fetch_host({port: world.rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/services/notes/zip', body: zip_of(files)});
    return {status: answer.status, body: JSON.parse(answer.body)};
}

// The same, not waited for: the request, for a sender that hangs up
function zip_send(world, files)
{
    const zip = zip_of(files);
    const out = http.request({port: world.rig.control_port, host: '127.0.0.1', path: '/api/v1/services/notes/zip', method: 'PUT', headers: {host: 'serviceman.localhost', authorization: `Bearer ${fetch_host.OWNER_TOKEN}`, 'content-length': zip.length}});

    // Hung up on by whichever end goes first
    out.on('error', () => null);
    out.end(zip);
    return out;
}

function zip_of(files)
{
    const names = Object.keys(files).filter(v => files[v] !== undefined);
    return zip_bytes(names.map(v => ({name: v, bytes: Buffer.from(files[v]), mode: v.startsWith('bin/') ? 0o755 : 0o644})));
}

async function visit(world)
{
    return (await world.rig.visit('notes.localhost', '/')).body;
}

async function pid_of(world)
{
    return (await world.rig.visit('notes.localhost', '/pid')).body;
}

async function service_of(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'notes');
}

// The stand-in docker's containers by name, [name, image, running], and every command it was asked
function containers()
{
    return Object.entries(docker_state().containers).map(v => [v[0], v[1].image, v[1].running]);
}

function docker_state()
{
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8'));
}
