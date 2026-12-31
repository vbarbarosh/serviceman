const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const copy_straight_of = require('../src/main/src/helpers/copy_straight_of');
const crypto = require('crypto');
const folder_removed = require('./folder_removed');
const free_port = require('./free_port');
const fs = require('fs');
const os = require('os');
const path = require('path');
const remote_call = require('../src/main/src/helpers/remote_call');
const remote_disk = require('../src/main/src/helpers/remote_disk');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');
const timers = require('timers/promises');
const transfer_queue = require('../modules/file_manager/server/transfer_queue');
const transfer_store = require('../modules/file_manager/server/transfer_store');

const AGENT = path.join(__dirname, '..', 'src', 'agent', 'index.js');
const DOCKER_BIN = path.join(__dirname, 'bin', 'docker');
const TOKENS = {server: 'a'.repeat(32), laptop: 'b'.repeat(32)};
const MB = 1024*1024;

// A copy by hand keeps the run bits alone and gives each file this machine's default: a key only
// its owner could read was open to every user where it landed. What is to stand in the place of
// what it copies has every mode, and a folder shut to others stays shut.
test('an exact copy gives every file and folder the mode it had, straight and through serviceman alike', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'notes');
    notes_make(from);
    const wanted = modes_under(from);
    for (const way of ['straight', 'serviceman']) {
        const queue = queue_make(rig, way);
        const item = await over(queue, queue.add({disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, way), name: 'moved'}, false, {exact: true}));
        assert.deepStrictEqual([item.phase, item.said, item.way], ['ok', '', way]);
        assert.deepStrictEqual(modes_under(path.join(rig.dir, way, 'moved')), wanted, way);
        assert.strictEqual(child_process.spawnSync('diff', ['-r', '--no-dereference', from, path.join(rig.dir, way, 'moved')]).status, 0, 'the same, name by name and byte by byte');
    }
});

// A setuid file is root's rights to whoever runs it, once an agent that is root writes it
test('an exact copy takes no setuid bit along', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'notes');
    notes_make(from);
    fs.chmodSync(path.join(from, 'bin', 'run'), 0o4755);
    const queue = queue_make(rig, 'straight');
    await over(queue, queue.add({disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b')}, false, {exact: true}));
    assert.strictEqual(fs.statSync(path.join(rig.dir, 'b', 'notes', 'bin', 'run')).mode & 0o7777, 0o755);
});

// A copy by hand leaves such a file out and goes on; what is to take the place of the folder
// would be the folder without it, and nobody would know
test('an exact copy ends for good at the first name it cannot read, and says which', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'notes');
    notes_make(from);
    fs.chmodSync(path.join(from, 'data', 'keys.json'), 0);
    const queue = queue_make(rig, 'straight');
    const item = await over(queue, queue.add({disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b')}, false, {exact: true}));
    assert.strictEqual(item.phase, 'error');
    assert.match(item.said, /data\/keys\.json" could not be copied: EACCES/);

    fs.chmodSync(path.join(from, 'data', 'keys.json'), 0o600);
    fs.chmodSync(path.join(from, 'data', 'shut'), 0);
    const shut = await over(queue, queue.add({disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'c')}, false, {exact: true}));
    fs.chmodSync(path.join(from, 'data', 'shut'), 0o700);
    assert.deepStrictEqual([shut.phase, fs.existsSync(path.join(rig.dir, 'c'))], ['error', false], 'nothing is written for a folder it cannot list');
    assert.match(shut.said, /data\/shut" could not be copied: EACCES/);
});

test('the folders that go another way are left out, with all in them, whether they can be read or not', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'notes');
    notes_make(from);
    fs.mkdirSync(path.join(from, 'data-old'));
    fs.chmodSync(path.join(from, 'data', 'shut'), 0);
    const queue = queue_make(rig, 'straight');
    const item = await over(queue, queue.add({disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b')}, false, {exact: true, without: ['data']}));
    fs.chmodSync(path.join(from, 'data', 'shut'), 0o700);
    assert.deepStrictEqual([item.phase, item.said], ['ok', '']);
    assert.deepStrictEqual(fs.readdirSync(path.join(rig.dir, 'b', 'notes')).sort(), ['bin', 'data-old', 'film.bin', 'link']);
});

// serviceman stopped in the middle of one: its folders have the modes they had all the same, the
// step that gives them being the last of the walk it wrote down
test('an exact copy goes on after a restart of its host, to the last mode', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'notes');
    notes_make(from);
    const store = transfer_store(path.join(rig.dir, 'kept'), () => null);
    let reads = 0;
    const first = queue_make(rig, 'serviceman', {store, disk_of: function (name, within, exact) {
        const disk = remote_disk(rig.app, rig.app.remote_by_name[name], {root: (within === undefined) ? undefined : [within], exact});

        // Its host goes while the big file is on its way, and what it was reading goes with it
        return Object.assign(disk, {part_write: function (dir, name, part_id, offset, source) {
            source.destroy();
            reads++;
            return new Promise(() => null);
        }});
    }});
    const id = first.add({disk: 'server', path: from}, {disk: 'laptop', dir: path.join(rig.dir, 'b'), name: 'moved'}, false, {exact: true, without: ['data/shut']}).id;
    await wait_until(() => reads > 0);

    const second = queue_make(rig, 'serviceman', {store});
    const item = second.items.find(v => v.id === id);
    await over(second, item);
    assert.deepStrictEqual([item.phase, item.said, item.exact, item.without], ['ok', '', true, ['data/shut']]);
    const wanted = Object.fromEntries(Object.entries(modes_under(from)).filter(v => (v[0].startsWith('data/shut') === false)));
    assert.deepStrictEqual(modes_under(path.join(rig.dir, 'b', 'moved')), wanted);
});

// What a container writes is its own user's, and docker alone reads it as it is: the folder and
// the volume go whole, as one tar, with whatever modes they have
test('a folder a container writes and a docker volume go as one tar, straight and through serviceman alike, and a volume keeps its labels', async function (t) {
    const rig = await rig_start(t);
    const from = path.join(rig.dir, 'a', 'notes');
    notes_make(from);
    const wanted = modes_under(from);
    for (const way of ['straight', 'serviceman']) {
        const queue = queue_make(rig, way);
        const to = path.join(rig.dir, way, 'data');
        await remote_call(rig.app, rig.app.remote_by_name.laptop, 'box', {action: 'make', source: to});
        const folder = await over(queue, queue.add({disk: 'server', path: from, box: true}, {disk: 'laptop', dir: to, box: {}}));
        assert.deepStrictEqual([folder.phase, folder.said, folder.way, folder.files], ['ok', '', way, 5]);
        assert.deepStrictEqual(modes_under(to), wanted, way);
        assert.strictEqual(child_process.spawnSync('diff', ['-r', '--no-dereference', from, to]).status, 0);

        const volume = await over(queue, queue.add({disk: 'laptop', path: to, box: true}, {disk: 'server', dir: `${way}_db`, box: {labels: {'com.docker.compose.project': 'shop', 'note': 'a, "b" = c'}}}));
        assert.deepStrictEqual([volume.phase, volume.said], ['ok', '']);
        assert.deepStrictEqual(modes_under(path.join(`${rig.docker_state}.volumes`, `${way}_db`)), wanted);
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.docker_state, 'utf8')).volumes[`${way}_db`].labels, {'com.docker.compose.project': 'shop', 'note': 'a, "b" = c'});
    }
});

test('a box that cannot be read says why in docker\'s own words, and what is not a folder from / is not deleted', async function (t) {
    const rig = await rig_start(t);
    const server = rig.app.remote_by_name.server;
    const none = path.join(rig.dir, 'none');
    await assert.rejects(remote_call(rig.app, server, 'box', {action: 'size', source: none}), /^Error: remote server: docker: Error response from daemon: invalid mount config for type "bind": bind source path does not exist: /);
    assert.strictEqual(fs.existsSync(none), false, 'and nothing is made there');
    for (const source of ['/', 'notes_db', '/tmp/../', '/tmp/', '']) {
        await assert.rejects(remote_call(rig.app, server, 'box', {action: 'remove', source}), /is not one$/, source);
    }

    // The agent's own folder, a throwaway one here
    const own = path.join(rig.dir, 'agent-server');
    await assert.rejects(remote_call(rig.app, server, 'box', {action: 'remove', source: own}), /holds the home of this machine's agent, and is not deleted$/);
    assert.strictEqual(fs.existsSync(own), true);
    fs.mkdirSync(path.join(rig.dir, 'gone', 'x'), {recursive: true});
    await remote_call(rig.app, server, 'box', {action: 'remove', source: path.join(rig.dir, 'gone')});
    assert.strictEqual(fs.existsSync(path.join(rig.dir, 'gone')), false);
});

// A program with a key only it may read, a folder shut to others, one its group writes, a link,
// an empty folder and a file that goes in parts
function notes_make(dir)
{
    fs.mkdirSync(path.join(dir, 'bin'), {recursive: true});
    fs.mkdirSync(path.join(dir, 'data', 'shut', 'in'), {recursive: true});
    fs.mkdirSync(path.join(dir, 'data', 'empty'));
    fs.writeFileSync(path.join(dir, 'bin', 'run'), 'exec node .\n');
    fs.writeFileSync(path.join(dir, 'data', 'keys.json'), '{"key": "secret"}');
    fs.writeFileSync(path.join(dir, 'data', 'shut', 'in', 'a.txt'), 'a');
    fs.writeFileSync(path.join(dir, 'data', 'shut', 'read-only'), 'b');
    fs.writeFileSync(path.join(dir, 'film.bin'), crypto.randomBytes(33*MB));
    fs.symlinkSync('data/keys.json', path.join(dir, 'link'));
    for (const [name, mode] of [['bin/run', 0o755], ['data/keys.json', 0o600], ['data/shut/read-only', 0o440], ['data/shut/in', 0o555], ['data/shut', 0o700], ['data/empty', 0o2775], ['film.bin', 0o640], ['.', 0o750]]) {
        fs.chmodSync(path.join(dir, name), mode);
    }
}

// Every name under a folder, itself as `.`, by its mode; a link by what it says
function modes_under(dir)
{
    const out = {};
    for (const name of ['.'].concat(fs.readdirSync(dir, {recursive: true}))) {
        const stat = fs.lstatSync(path.join(dir, name));
        out[name] = stat.isSymbolicLink() ? fs.readlinkSync(path.join(dir, name)) : (stat.mode & 0o7777).toString(8);
    }
    return out;
}

function queue_make(rig, way, more)
{
    return transfer_queue(Object.assign({
        disk_of: (name, within, exact) => remote_disk(rig.app, rig.app.remote_by_name[name], {root: (within === undefined) ? undefined : [within], exact}),
        straight_of: (from, to) => ((way === 'straight') ? copy_straight_of(rig.app, from, to) : {peer: null, why: 'a test'}),
    }, more));
}

async function over(queue, item)
{
    await wait_until(() => ['ok', 'error'].includes(item.phase));
    return item;
}

// serviceman with two machines on this computer, their agents reached by each other, docker on
// both the tests' stand-in
async function rig_start(t)
{
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-exact-')));
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    }, __dirname));
    app.state_dir = path.join(dir, 'state');
    const docker_state = path.join(dir, 'docker.json');
    const servers = await server_start(app);
    const agents = [];
    t.after(async function () {
        for (const agent of agents) {
            agent.kill('SIGKILL');
        }
        for (const remote of app.remotes) {
            if (remote.state.socket !== null) {
                remote.state.socket.destroy();
            }
        }
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        child_process.spawnSync('chmod', ['-R', 'u+rwX', dir]);
        await wait_until(() => folder_removed(dir));
    });
    for (const name of Object.keys(TOKENS)) {
        const env = {SERVICEMAN_AGENT_DIR: path.join(dir, `agent-${name}`), SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port()), SERVICEMAN_TEST_STATE: docker_state, SERVICEMAN_LOG_DIR: 'none'};
        fs.mkdirSync(env.SERVICEMAN_AGENT_DIR);
        agents.push(child_process.spawn(process.execPath, [AGENT, '--url', `http://127.0.0.1:${servers.control.address().port}`, '--token', TOKENS[name], '--docker', DOCKER_BIN], {stdio: 'ignore', env: Object.assign({}, process.env, env)}));
    }
    await wait_until(() => app.remotes.every(v => (v.state.phase === 'online') && (v.state.doors_peer !== null)));
    return {dir, app, docker_state};
}

async function wait_until(ready)
{
    const end = Date.now() + 20000;
    while ((await ready()) === false) {
        assert.ok(Date.now() < end, `not within 20 s: ${ready}`);
        await timers.setTimeout(20);
    }
}
