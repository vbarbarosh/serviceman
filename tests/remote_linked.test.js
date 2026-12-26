const assert = require('assert');
const fs = require('fs');
const path = require('path');
const remote_linked_known = require('../src/main/src/helpers/remote_linked_known');
const story_rig = require('./stories/story_rig');
const test = require('node:test');

const TOKENS = {laptop: 'a'.repeat(32), server: 'b'.repeat(32), vps1: 'c'.repeat(32), vps2: 'd'.repeat(32)};

// A machine named half a minute ago was said to have gone away, as one whose agent was cut off; and
// what was known of the machines that are away went with every restart of serviceman
test('a machine only named so far is told from one that went, after a restart of serviceman too', async function (t) {
    const json = {listen: {host: '127.0.0.1', port: 0}, control: {host: 'serviceman.localhost', port: 0}, remotes: [{name: 'laptop', token: TOKENS.laptop}, {name: 'server', token: TOKENS.server}], services: []};
    const rig = await story_rig(t, json);
    const vps1 = {name: 'vps1', token: TOKENS.vps1};
    assert.strictEqual((await rig.call('POST', '/api/v1/remotes', {remote: vps1})).status, 200);
    assert.deepStrictEqual(await stands_of(rig, 'vps1'), {phase: 'offline', linked_once: false, left: false});
    assert.deepStrictEqual(await stands_of(rig, 'server'), {phase: 'offline', linked_once: true, left: false}, 'in the config before it was kept: not known');

    const laptop = await rig.machine_start({token: TOKENS.laptop});
    await rig.until(async () => (await remote_of(rig, 'laptop')).phase === 'online', 'laptop dials in');
    laptop.process.kill('SIGKILL');
    await rig.until(async () => (await remote_of(rig, 'laptop')).phase === 'offline', 'laptop goes');
    const {left_at} = await remote_of(rig, 'laptop');
    assert.strictEqual(typeof left_at, 'number');

    // The rig starts it on the config it was given
    await rig.serviceman_stop();
    json.remotes.push(vps1);
    await rig.serviceman_start();
    assert.deepStrictEqual(await stands_of(rig, 'vps1'), {phase: 'offline', linked_once: false, left: false});
    assert.deepStrictEqual(await stands_of(rig, 'laptop'), {phase: 'offline', linked_once: true, left: true});
    assert.strictEqual((await remote_of(rig, 'laptop')).left_at, left_at, 'since when it is away is known');

    // Its line is run there at last
    await rig.machine_start({token: TOKENS.vps1});
    await rig.until(async () => (await remote_of(rig, 'vps1')).phase === 'online', 'vps1 dials in');
    assert.strictEqual((await remote_of(rig, 'vps1')).linked_once, true);

    // One that is away keeps it under a new name, and one taken out leaves none of it to the next
    // machine of its name
    assert.strictEqual((await rig.call('PUT', '/api/v1/remotes/laptop', {remote: {name: 'desktop', token: TOKENS.laptop}})).status, 200);
    assert.strictEqual((await remote_of(rig, 'desktop')).left_at, left_at);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/remotes/desktop')).status, 200);
    assert.strictEqual((await rig.call('POST', '/api/v1/remotes', {remote: {name: 'desktop', token: TOKENS.vps2}})).status, 200);
    assert.deepStrictEqual(await stands_of(rig, 'desktop'), {phase: 'offline', linked_once: false, left: false});
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(rig.dir, 'state', 'remotes_linked.json'), 'utf8')), {vps1: 'up', desktop: 'never'});
});

// A disk that is full or read-only costs what is kept of a machine, not its link
test('what cannot be read or written is said in the log, and is known until serviceman stops', function (t) {
    t.mock.method(console, 'log', () => {});
    const app = {log_lines: [], file_log: null, log_group: null, log_stdout_time: true, state_dir: path.join(__filename, 'under-a-file')};
    assert.strictEqual(remote_linked_known(app, 'vps1', 'up'), 'up');
    assert.strictEqual(remote_linked_known(app, 'vps1'), 'up');
    assert.deepStrictEqual(app.log_lines.map(v => /\[(\w+)\]\s+(remote=\w+)?/.exec(v)).map(v => [v[1], v[2]]), [['remotes_linked_read_error', undefined], ['remotes_linked_write_error', 'remote=vps1']]);
});

async function stands_of(rig, name)
{
    const found = await remote_of(rig, name);
    return {phase: found.phase, linked_once: found.linked_once, left: (found.left_at !== null)};
}

async function remote_of(rig, name)
{
    return (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => v.name === name);
}
