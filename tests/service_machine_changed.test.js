const assert = require('assert');
const free_port = require('./free_port');
const fs = require('fs');
const story_rig = require('./stories/story_rig');
const test = require('node:test');

const TOKENS = {laptop: 'a'.repeat(32), vps1: 'b'.repeat(32)};

// Says which program answers, and on which machine: its agent's folder is in its environment
const WHOAMI = 'require(\'http\').createServer((req, res) => res.end(process.pid + \' \' + process.env.SERVICEMAN_AGENT_DIR)).listen(Number(process.env.PORT), \'127.0.0.1\')';

// Given another machine in its Settings, a program went on running where it was, for good:
// serviceman called it stopped, asked that machine for it no more, and the next visit started a
// second one. A bot with one token then answered twice.
test('a program given another machine stops on the one it leaves, and the next visit starts it on the new one', async function (t) {
    const {rig, machines} = await world_start(t);
    const service = await whoami(rig);
    const [pid, where] = (await rig.visit('whoami.localhost', '/')).body.split(' ');
    assert.strictEqual(where, machines.laptop.dir);

    const saved = await rig.call('PUT', '/api/v1/services/whoami', {service: Object.assign({}, service, {remote: 'vps1'})});
    assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
    assert.deepStrictEqual(saved.body.notes, ['whoami: the definition changed', 'whoami: stopped on laptop, which it runs on no more']);
    assert.strictEqual(is_running(pid), false, 'the one on the laptop has ended');
    assert.strictEqual((await rig.visit('whoami.localhost', '/')).body.split(' ')[1], machines.vps1.dir);
});

// The same machine under a new name, written in the config editor with the service that names it,
// and a list the machine stays on: nothing of either says that the program is to leave
test('a program goes on running where it is when its machine is renamed, and while its list still names it', async function (t) {
    const {rig} = await world_start(t);
    const service = await whoami(rig);
    const [pid] = (await rig.visit('whoami.localhost', '/')).body.split(' ');

    const listed = await rig.call('PUT', '/api/v1/services/whoami', {service: Object.assign({}, service, {remote: undefined, remotes: ['vps1', 'laptop']})});
    assert.deepStrictEqual(listed.body.notes, ['whoami: the definition changed']);
    assert.strictEqual((await rig.visit('whoami.localhost', '/')).body.split(' ')[0], pid, 'the same program answers');

    const held = (await rig.call('GET', '/api/v1/config')).body;
    const renamed = await rig.call('POST', '/api/v1/config', {text: held.text.replaceAll('"laptop"', '"macbook"'), hash: held.hash});
    assert.strictEqual(renamed.status, 200, JSON.stringify(renamed.body));
    assert.strictEqual(renamed.body.notes.some(v => /stopped on|left running/.test(v)), false, renamed.body.notes.join('; '));
    assert.strictEqual(is_running(pid), true);
    await rig.until(async () => (await phase_of(rig, 'macbook')) === 'online', 'the renamed machine dials in');
    await rig.until(async () => (await rig.visit('whoami.localhost', '/')).body.split(' ')[0] === pid, 'the same program answers under the new name');
});

// serviceman starts and stops nothing of an app that already runs: another machine for it is an
// address changed, and nothing of it is said to have stopped
test('an app that already runs is given another machine with nothing stopped', async function (t) {
    const {rig} = await world_start(t);
    const service = {name: 'dashboard', type: 'external', remote: 'laptop', upstream: '127.0.0.1:7000', publish: {host: 'dashboard.localhost'}};
    await rig.call('POST', '/api/v1/services', {service});
    const saved = await rig.call('PUT', '/api/v1/services/dashboard', {service: Object.assign({}, service, {remote: 'vps1'})});
    assert.deepStrictEqual(saved.body.notes, ['dashboard: the definition changed']);
    assert.strictEqual(rig.lines.some(v => /\[service_stop_begin\]/.test(v)), false);
});

// Nobody can ask a machine that is away to stop anything: the save goes through, and says it
test('a program given another machine while its own is away is saved, and what is left there is said', async function (t) {
    const {rig, machines} = await world_start(t);
    const service = await whoami(rig);
    const [pid] = (await rig.visit('whoami.localhost', '/')).body.split(' ');
    machines.laptop.process.kill('SIGKILL');
    await rig.until(async () => (await phase_of(rig, 'laptop')) !== 'online', 'the laptop is away');

    const saved = await rig.call('PUT', '/api/v1/services/whoami', {service: Object.assign({}, service, {remote: 'vps1'})});
    assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
    assert.strictEqual(saved.body.notes.filter(v => v.startsWith('whoami: left running on laptop — ')).length, 1, saved.body.notes.join('; '));
    assert.strictEqual(is_running(pid), true);
});

async function world_start(t)
{
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    });
    const machines = {};
    for (const name of Object.keys(TOKENS)) {
        machines[name] = rig.machine_start({token: TOKENS[name]});
        await rig.until(async () => (await phase_of(rig, name)) === 'online', `${name} dials in`);
    }
    return {rig, machines};
}

async function whoami(rig)
{
    const port = await free_port();
    const out = {name: 'whoami', type: 'shell', remote: 'laptop', argv: [process.execPath, '-e', WHOAMI], publish: {host: 'whoami.localhost', port}};
    const made = await rig.call('POST', '/api/v1/services', {service: out});
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    return out;
}

async function phase_of(rig, name)
{
    const found = (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => v.name === name);
    return (found === undefined) ? null : found.phase;
}

// Whether the process is there still, one that ended and was not collected yet aside
function is_running(pid)
{
    try {
        return (/^State:\s+Z/m.test(fs.readFileSync(`/proc/${pid}/status`, 'utf8')) === false);
    }
    catch {
        return false;
    }
}
