const assert = require('assert');
const link_send_message = require('../src/helpers/link_send_message');
const net = require('net');
const remote_attach = require('../src/main/src/helpers/remote_attach');
const remote_call = require('../src/main/src/helpers/remote_call');
const remote_state = require('../src/main/src/helpers/remote_state');
const test = require('node:test');

const MINUTE = 60000;

// A download of a big image over a slow link takes longer than the ten minutes a docker command
// is waited for. Serviceman once gave it up at ten minutes, at any percent, while the machine
// went on with it
test('a command is waited for as long as it prints', async function (t) {
    const machine = await machine_make(t);
    const answer = machine.call('docker', {argv: ['pull', 'planner:2'], service: 'planner'});
    for (let i = 0; i < 8; i++) {
        t.mock.timers.tick(9*MINUTE);
        await machine.say('planner', `a1b2c3d4e5f6: Downloading ${i*50}MB/400MB`);
    }
    await machine.reply(1, {ok: true, code: 0});
    assert.deepStrictEqual(await answer, {ok: true, code: 0});
});

test('a command that prints no more is given up ten minutes after its last line', async function (t) {
    const machine = await machine_make(t);
    const answer = machine.call('docker', {argv: ['pull', 'planner:2'], service: 'planner'});
    t.mock.timers.tick(9*MINUTE);
    await machine.say('planner', 'a1b2c3d4e5f6: Downloading 50MB/400MB');
    t.mock.timers.tick(9*MINUTE);
    assert.strictEqual(machine.waits(), 1);
    t.mock.timers.tick(MINUTE);
    await assert.rejects(answer, /^Error: No response from vps1 in 10m 0s$/);
    assert.strictEqual(machine.waits(), 0);
});

test('what another service\'s command prints keeps nobody waiting', async function (t) {
    const machine = await machine_make(t);
    const answer = machine.call('docker', {argv: ['pull', 'planner:2'], service: 'planner'});
    const silent = machine.call('docker', {argv: ['port', 'planner']});
    t.mock.timers.tick(9*MINUTE);
    await machine.say('photos', 'f6e5d4c3b2a1: Downloading 1MB/2MB');
    t.mock.timers.tick(MINUTE);
    await assert.rejects(answer, /^Error: No response from vps1 in 10m 0s$/);
    await assert.rejects(silent, /^Error: No response from vps1 in 10m 0s$/);
});

// vps1 on a link of its own, its clock in the test's hands: {call, say, reply, waits}
async function machine_make(t)
{
    const app = {log_lines: [], log_stdout_time: false, config: {join: null}, service_by_name: {}, apps_making: {}};
    const remote = {name: 'vps1', title: null, tags: [], machine: null, state: remote_state()};
    const server = net.createServer();
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    const accepted = new Promise(v => server.once('connection', v));
    const agent = net.connect(server.address().port, '127.0.0.1');
    const host = await accepted;
    t.after(function () {
        host.removeAllListeners('close');
        host.destroy();
        agent.destroy();
        server.close();
    });
    t.mock.method(console, 'log', function () {});
    t.mock.timers.enable({apis: ['setTimeout']});
    agent.resume();
    remote_attach(app, remote, host);
    remote.state.phase = 'online';

    // What the machine sent is here once serviceman has written it down or handed it on
    async function until(ok) {
        while ((ok() === false) && (host.destroyed === false)) {
            await new Promise(v => setImmediate(v));
        }
        assert.strictEqual(host.destroyed, false, 'the link stands');
    }
    return {
        // A call given up before the test looks at it is a refusal all the same, and no crash
        call: function (method, params) {
            const answer = remote_call(app, remote, method, params, 10*MINUTE);
            answer.catch(() => null);
            return answer;
        },
        say: async function (service, words) {
            const count = app.log_lines.length;
            link_send_message(agent, {type: 'log', group: 'c1b2c3d4e5f6', sender: 'agent_call_stdout', words, service});
            await until(() => app.log_lines.slice(count).some(v => v.includes(words)));
        },
        reply: async function (id, value) {
            link_send_message(agent, {type: 'reply', id, ok: true, value});
            await until(() => remote.state.calls[id] === undefined);
        },
        waits: function () {
            return Object.keys(remote.state.calls).length;
        },
    };
}
