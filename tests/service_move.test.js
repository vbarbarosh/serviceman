const assert = require('assert');
const crypto = require('crypto');
const free_port = require('./free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./stories/story_rig');
const test = require('node:test');

const TOKENS = {laptop: 'a'.repeat(32), vps1: 'b'.repeat(32)};
const MB = 1024*1024;

// Answers with the machine it runs on, by its agent's folder, and with what its data/ holds
const SERVER = `
const fs = require('fs');
require('http').createServer(function (req, res) {
    res.end(process.env.SERVICEMAN_AGENT_DIR + ' ' + fs.readFileSync(__dirname + '/data/notes.txt', 'utf8'));
}).listen(Number(process.env.PORT), '127.0.0.1');
`;

// A program that needs what the other machine lacks: found out only by starting it there
test('a move whose service does not start there goes back: it answers where it was, and nothing of it is left there', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1, folder} = world;
    fs.writeFileSync(path.join(folder, 'bin', 'run'), `#!/bin/sh\n[ -f "$SERVICEMAN_AGENT_DIR/libfoo" ] || { echo "libfoo is not here" >&2; exit 1; }\nexec ${process.execPath} server.js\n`);
    fs.writeFileSync(path.join(laptop.dir, 'libfoo'), '');
    const before = JSON.parse(fs.readFileSync(rig.config_path, 'utf8'));
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);

    const ended = await moved(world, {to: 'vps1'});
    assert.deepStrictEqual([ended.ok, ended.from, ended.to], [false, 'laptop', 'vps1']);
    assert.match(ended.reason, /its program ended \(code 1\) before anything answered/);
    assert.ok(ended.lines.includes('libfoo is not here'), JSON.stringify(ended));
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')), before);
    assert.strictEqual(fs.existsSync(path.join(vps1.dir, 'services', 'notes')), false);
    await rig.until(async () => (await notes_of(rig)).phase === 'running', 'it is up again where it was');
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
    assert.deepStrictEqual((await notes_of(rig)).move.left, []);

    // Put away once it is read; the next move is a new one
    await rig.call('DELETE', '/api/v1/services/notes/move');
    assert.strictEqual((await notes_of(rig)).move.ended, null);
});

// The machine copied to stops answering in the middle: the copy waits for it, the person does not
test('a move is stopped by hand while its files go, and the service is up where it was', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1, folder} = world;
    fs.writeFileSync(path.join(folder, 'film.bin'), crypto.randomBytes(90*MB));
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
    vps1.process.kill('SIGSTOP');
    t.after(() => vps1.process.kill('SIGCONT'));

    // The plan asks it too, and is made before it stands still
    vps1.process.kill('SIGCONT');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'})).status, 200);
    vps1.process.kill('SIGSTOP');
    await rig.until(async () => ['stopping', 'copying'].includes((await notes_of(rig)).move.going.step), 'it is stopped for the move');

    for (const [method, url, body] of [['PUT', '/api/v1/services/notes', {service: Object.assign({}, world.service, {title: 'Notes'})}], ['DELETE', '/api/v1/services/notes'], ['POST', '/api/v1/services/notes/stop'], ['DELETE', '/api/v1/remotes/vps1'], ['POST', '/api/v1/services/notes/move', {to: 'vps1'}]]) {
        const refused = await rig.call(method, url, body);
        assert.deepStrictEqual([refused.status, /on its way/.test(refused.body.error)], [409, true], `${method} ${url}: ${JSON.stringify(refused.body)}`);
    }
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/notes/move')).status, 200);
    vps1.process.kill('SIGCONT');
    await rig.until(async () => (await notes_of(rig)).move.ended !== null, 'the move ends');
    assert.deepStrictEqual([(await notes_of(rig)).move.ended.ok, (await notes_of(rig)).move.ended.reason], [false, 'it was stopped by hand']);
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
    assert.strictEqual(fs.existsSync(path.join(vps1.dir, 'services', 'notes')), false);
});

// serviceman is built and started again in the middle: nobody has to begin the move once more
test('a move goes on by itself after a restart of serviceman, and nothing starts the service where its files are half gone', async function (t) {
    const world = await world_start(t, {policy: {start: 'always'}});
    const {rig, vps1, folder} = world;
    fs.writeFileSync(path.join(folder, 'film.bin'), crypto.randomBytes(200*MB));
    await rig.until(async () => (await notes_of(rig)).phase === 'running', 'it is up');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'})).status, 200);
    await rig.until(() => fs.existsSync(path.join(vps1.dir, 'services', 'notes', '.film.bin.part')) || part_there(vps1), 'its big file is on its way');
    vps1.process.kill('SIGSTOP');
    await rig.serviceman_stop();
    vps1.process.kill('SIGCONT');
    world.json.services = JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services;
    const at = rig.lines.length;
    await rig.serviceman_start();
    await rig.until(async () => (await notes_of(rig)).move.ended !== null, 'the move ends');
    const notes = await notes_of(rig);
    assert.deepStrictEqual([notes.move.ended.ok, notes.move.ended.reason, notes.instances[0].remote], [true, '', 'vps1']);
    assert.strictEqual(await visit(world), `${vps1.dir} hers`);
    assert.strictEqual(hash_of(path.join(vps1.dir, 'services', 'notes', 'film.bin')), hash_of(path.join(folder, 'film.bin')));
    const lines = rig.lines.slice(at);
    assert.strictEqual(lines.some(v => /\[service_move_continued\] service=notes from=laptop to=vps1 step=copying/.test(v)), true, lines.join('\n'));
    assert.strictEqual(lines.some(v => /\[remote_reserved\] service=notes .*remote=laptop/.test(v)), false, 'the laptop started nothing');
});

// Back where it was: what it left there is older than what comes, and goes for it
test('a service moved back finds what it left, which gives way to what it brings', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1, folder} = world;
    const there = path.join(vps1.dir, 'services', 'notes');
    assert.strictEqual((await moved(world, {to: 'vps1'})).ok, true);
    fs.writeFileSync(path.join(there, 'data', 'notes.txt'), 'newer');

    const plan = (await rig.call('GET', '/api/v1/services/notes/move?to=laptop')).body;
    assert.deepStrictEqual([plan.stops, plan.folder.to, plan.things.map(v => v.there)], [[], folder, ['left']]);
    assert.strictEqual((await moved(world, {to: 'laptop'})).ok, true);
    assert.strictEqual(await visit(world), `${laptop.dir} newer`);
    assert.deepStrictEqual(fs.readdirSync(path.dirname(folder)), ['notes'], 'nothing is left beside it');
    assert.deepStrictEqual((await notes_of(rig)).move.left.map(v => [v.machine, v.paths]), [['vps1', [there]]]);
});

test('what stands in the way of a move is said before anything is touched', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1, folder} = world;
    const there = path.join(vps1.dir, 'services', 'notes');
    async function stops(query) {
        return (await rig.call('GET', `/api/v1/services/notes/move?${query}`)).body.stops;
    }
    assert.deepStrictEqual(await stops('to=laptop'), ['notes runs on laptop already']);
    assert.deepStrictEqual(await stops('to=vps9'), ['no remote named vps9 is in the config']);
    assert.deepStrictEqual(await stops('to=vps1&folder=apps/notes'), ['its folder there is a path from /']);

    // Somebody's own folder of that name: never written into, and used as it is only when asked to
    fs.mkdirSync(there, {recursive: true});
    assert.deepStrictEqual(await stops('to=vps1'), [], 'an empty one is nothing');
    fs.cpSync(folder, there, {recursive: true});
    fs.writeFileSync(path.join(there, 'data', 'notes.txt'), 'cloned by hand');
    assert.deepStrictEqual(await stops('to=vps1'), [`${there} is on vps1 already, and is not empty: pick another folder for it, or run it in the one there`]);
    const refused = await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'});
    assert.deepStrictEqual([refused.status, refused.body.stops.length], [409, 1]);
    assert.deepStrictEqual(await stops(`to=vps1&folder=${path.join(vps1.dir, 'elsewhere')}`), []);
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);

    assert.strictEqual((await moved(world, {to: 'vps1', use: [there]})).ok, true);
    assert.strictEqual(await visit(world), `${vps1.dir} cloned by hand`);
    vps1.process.kill('SIGKILL');
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[1].phase !== 'online', 'vps1 is away');
    assert.deepStrictEqual(await stops('to=laptop'), ['vps1 is not connected, and its files are there: move it once vps1 is back']);
});

// An exact copy or none: a file its agent may not read would be missing there, and nobody would know
test('a move ends where it began when a file of it cannot be read', async function (t) {
    const world = await world_start(t);
    const {laptop, vps1, folder} = world;
    fs.writeFileSync(path.join(folder, 'data', 'root.key'), 'k', {mode: 0});
    const ended = await moved(world, {to: 'vps1'});
    assert.strictEqual(ended.ok, false);
    assert.match(ended.reason, /data\/root\.key" could not be copied: EACCES/);
    assert.strictEqual(fs.existsSync(path.join(vps1.dir, 'services', 'notes')), false);
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
});

test('one stopped by hand stays stopped on its new machine, and one that stores in the agent\'s folder has it there', async function (t) {
    const world = await world_start(t, {folders: [{path: null}], env: {NOTES: 'set below'}});
    const {rig, laptop, vps1, folder} = world;

    // Its variable names its own folder, and a file beside it
    const service = Object.assign({}, world.service, {env: {NOTES: `${folder}/data`, SHARED: '/etc/hostname'}});
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes', {service})).status, 200);
    fs.mkdirSync(path.join(laptop.dir, 'data', 'notes', 'files'), {recursive: true});
    fs.writeFileSync(path.join(laptop.dir, 'data', 'notes', 'files', 'photo.jpg'), 'photo');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/stop')).status, 202);
    assert.strictEqual((await moved(world, {to: 'vps1'})).ok, true);
    const notes = await notes_of(rig);
    assert.deepStrictEqual([notes.phase, notes.held], ['stopped', true]);
    assert.strictEqual(fs.readFileSync(path.join(vps1.dir, 'data', 'notes', 'files', 'photo.jpg'), 'utf8'), 'photo');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services[0].env, {NOTES: `${path.join(vps1.dir, 'services', 'notes')}/data`, SHARED: '/etc/hostname'});
    assert.strictEqual(fs.existsSync(path.join(laptop.dir, 'programs', 'notes.1.start')), false, 'the environment of its last start is gone from the laptop');
});

// Its port, brought to the VPS, is there by itself once it runs there; the others come along
test('the forwards that are part of a service come from its new machine, and one that would reach itself is let go', async function (t) {
    const world = await world_start(t);
    const {rig} = world;
    const port = world.service.publish.port;
    const forwards = [{label: 'notes → vps1', from: {remote: 'laptop', port}, to: {remote: 'vps1', port}}, {label: 'notes → here', from: {remote: 'laptop', port}, to: {here: true, socket: 'sockets/notes.sock'}}];
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes', {service: world.service, forwards})).status, 200);
    const plan = (await rig.call('GET', '/api/v1/services/notes/move?to=vps1')).body;
    assert.deepStrictEqual([plan.stops, plan.stays], [[], ['the forward notes → vps1 is let go: its port is on vps1 by itself then']]);
    assert.strictEqual((await moved(world, {to: 'vps1'})).ok, true);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).forwards, [{label: 'notes → here', from: {remote: 'vps1', port}, to: {here: true, socket: 'sockets/notes.sock'}, service: 'notes'}]);
});

// Its setup there takes a while and fails. Whoever came meanwhile waited for the service as the
// config had it then, on a machine it is on no more
test('a visitor who comes while a move sets it up there is answered where it was, once that fails', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, folder} = world;
    fs.writeFileSync(path.join(folder, 'bin', 'configure'), '#!/bin/sh\ntouch "$SERVICEMAN_AGENT_DIR/configuring"\nsleep 2\necho "no compiler here" >&2\nexit 1\n', {mode: 0o755});
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'})).status, 200);
    await rig.until(() => fs.existsSync(path.join(world.vps1.dir, 'configuring')), 'its setup is under way there');
    const waited = visit(world);
    await rig.until(async () => (await notes_of(rig)).move.ended !== null, 'the move ends');
    assert.strictEqual(await waited, `${laptop.dir} hers`);
    assert.match((await notes_of(rig)).move.ended.reason, /bin\/configure failed — no compiler here/);
});

// What bin/configure made on the old machine may not run on this one: half of it done is not done
test('a move whose setup there was cut by a restart of serviceman sets it up again', async function (t) {
    const world = await world_start(t);
    const {rig, vps1, folder} = world;
    fs.writeFileSync(path.join(folder, 'bin', 'configure'), '#!/bin/sh\necho begun >> data/setup\nsleep 2\necho done >> data/setup\n', {mode: 0o755});
    const setup = path.join(vps1.dir, 'services', 'notes', 'data', 'setup');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'})).status, 200);
    await rig.until(() => fs.existsSync(setup), 'its setup is under way there');
    await rig.serviceman_stop();
    fs.writeFileSync(setup, 'cut\n');
    world.json.services = JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services;
    await rig.serviceman_start();
    await rig.until(async () => (await notes_of(rig)).move.ended !== null, 'the move ends');
    assert.strictEqual((await notes_of(rig)).move.ended.ok, true);
    assert.match(fs.readFileSync(setup, 'utf8'), /begun\n(done\n)?.*done\n$/s, 'from its start to its end');
});

// The plan found the place empty; what a person put there since is not copied into, nor taken away
// with what the move brought
test('what came to stand there after the plan was made stays as it is, and the move goes back', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1, folder} = world;
    fs.writeFileSync(path.join(folder, 'bin', 'run'), `#!/bin/sh\n${process.execPath} server.js &\ntrap 'touch "$SERVICEMAN_AGENT_DIR/stopping"; sleep 2; kill $!; exit 0' TERM\nwait\n`);
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'})).status, 200);
    await rig.until(() => fs.existsSync(path.join(laptop.dir, 'stopping')), 'it is being stopped');
    const there = path.join(vps1.dir, 'services', 'notes');
    fs.mkdirSync(there, {recursive: true});
    fs.writeFileSync(path.join(there, 'somebody.txt'), 'somebody else\'s');
    await rig.until(async () => (await notes_of(rig)).move.ended !== null, 'the move ends');
    const {ended} = (await notes_of(rig)).move;
    assert.deepStrictEqual([ended.ok, ended.reason], [false, `something came to stand at ${there} on vps1 since the move began`]);
    assert.deepStrictEqual(fs.readdirSync(there), ['somebody.txt']);
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
});

// Its page draws how far the files are from what the status says of them
test('the status says how far the files of a move are', async function (t) {
    const world = await world_start(t);
    const {rig, folder} = world;
    fs.writeFileSync(path.join(folder, 'film.bin'), crypto.randomBytes(300*MB));
    const seen = [];
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'})).status, 200);
    await rig.until(async function () {
        const now = await notes_of(rig);
        if (now.copy !== null) {
            seen.push(now.copy);
        }
        return now.move.going === null;
    }, 'the move ends');
    const last = seen.at(-1);
    assert.strictEqual(last.title, 'notes to vps1');
    assert.ok(last.bytes > 300*MB, JSON.stringify(last));
    assert.ok(seen.some(v => (v.bytes_done > 0) && (v.bytes_done <= v.bytes)), `${seen.length} looks, the last ${JSON.stringify(last)}`);
    assert.ok(seen.some(v => (v.files === 4)), 'how many files there are is said once they are counted');
    assert.ok(seen.some(v => (v.now !== null) && (v.now.label.includes('film.bin'))), JSON.stringify(last));
});

// A save is held to the moves under way, and to nothing where none is
test('a config broken by hand on the disk is mended by a save, as before there were moves', async function (t) {
    const {rig} = await world_start(t);
    const good = fs.readFileSync(rig.config_path, 'utf8');
    fs.writeFileSync(rig.config_path, good.replace('"services": [', '"services": [,'));
    const read = await rig.call('GET', '/api/v1/config');
    const saved = await rig.call('POST', '/api/v1/config', {text: good, hash: read.body.hash});
    assert.deepStrictEqual([saved.status, fs.readFileSync(rig.config_path, 'utf8')], [200, good], JSON.stringify(saved.body));
});

// What it left is deleted because nothing needs it there. Put back on that machine by hand, in its
// Settings, it runs from those files again; and another service may have run from them all along
test('what a move left is not deleted while anything runs from it', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, folder} = world;
    const other = {name: 'report', type: 'shell', remote: 'laptop', cwd: path.join(folder, 'data'), argv: [process.execPath, '-e', 'setInterval(() => 0, 1000)'], policy: {start: 'always'}};
    const made = await rig.call('POST', '/api/v1/services', {service: other});
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    assert.strictEqual((await moved(world, {to: 'vps1'})).ok, true);

    const used = await rig.call('POST', '/api/v1/services/notes/move/left', {machine: 'laptop', delete: true});
    assert.deepStrictEqual([used.status, used.body.error], [409, `report runs in ${folder}/data on laptop: move it, or remove it, before that is deleted`]);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/report')).status, 200);

    const back = await rig.call('PUT', '/api/v1/services/notes', {service: world.service});
    assert.strictEqual(back.status, 200, JSON.stringify(back.body));
    assert.deepStrictEqual((await notes_of(rig)).move.left, [], 'nothing is offered to be deleted');
    const live = await rig.call('POST', '/api/v1/services/notes/move/left', {machine: 'laptop', delete: true});
    assert.deepStrictEqual([live.status, live.body.error], [409, 'notes runs on laptop, from what is there']);
    assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8'), 'hers');
    assert.strictEqual(await visit(world), `${laptop.dir} hers`);
});

// serviceman with a laptop and a VPS, and an app folder on the laptop: data/notes.txt says "hers".
// json is the config the rig starts serviceman on, again too
async function world_start(t, more)
{
    const json = {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    };
    const rig = await story_rig(t, json);
    const laptop = rig.machine_start({token: TOKENS.laptop});
    const vps1 = rig.machine_start({token: TOKENS.vps1});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both machines dial in');
    const folder = path.join(laptop.dir, 'services', 'notes');
    fs.mkdirSync(path.join(folder, 'bin'), {recursive: true});
    fs.mkdirSync(path.join(folder, 'data'));
    fs.writeFileSync(path.join(folder, 'bin', 'run'), `#!/bin/sh\nexec ${process.execPath} server.js\n`, {mode: 0o755});
    fs.writeFileSync(path.join(folder, 'server.js'), SERVER);
    fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'hers');
    const service = Object.assign({name: 'notes', type: 'shell', remote: 'laptop', cwd: folder, command: 'bin/run', publish: {host: 'notes.localhost', port: await free_port()}}, more);
    const made = await rig.call('POST', '/api/v1/services', {service});
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    return {rig, json, laptop, vps1, folder, service};
}

// The service moved, to its end: {ok, from, to, at, reason}
async function moved(world, asked)
{
    const begun = await world.rig.call('POST', '/api/v1/services/notes/move', asked);
    assert.strictEqual(begun.status, 200, JSON.stringify(begun.body));
    await world.rig.until(async () => (await notes_of(world.rig)).move.ended !== null, 'the move ends');
    return (await notes_of(world.rig)).move.ended;
}

async function visit(world)
{
    return (await world.rig.visit('notes.localhost', '/')).body;
}

async function notes_of(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'notes');
}

function part_there(machine)
{
    const dir = path.join(machine.dir, 'services', 'notes');
    return fs.existsSync(dir) && fs.readdirSync(dir).some(v => v.startsWith('.film.bin.'));
}

function hash_of(file)
{
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
