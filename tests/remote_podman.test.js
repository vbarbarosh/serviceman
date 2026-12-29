const assert = require('assert');
const assert_remote_has_init = require('../src/main/src/helpers/assert_remote_has_init');
const remote_said_refusal = require('../src/main/src/helpers/remote_said_refusal');
const test = require('node:test');

const PODMAN = {name: 'podman', rootless: true, init: true};

test('a machine whose podman has no init is asked again, and only then refuses a program in an image', async function () {
    const without = remote_make({engine: Object.assign({}, PODMAN, {init: false})}, () => ({engine: Object.assign({}, PODMAN, {init: false})}));
    await assert.rejects(assert_remote_has_init({}, without), {message: 'podman on vps1 has no catatonit, which it runs a program under so that a stop reaches it. Install it there, sudo apt install catatonit, and start the service again'});
    assert.deepStrictEqual(without.asked, ['resources']);

    // Installed since the hello
    const mended = remote_make({engine: Object.assign({}, PODMAN, {init: false})}, () => ({engine: PODMAN}));
    await assert_remote_has_init({}, mended);
    await assert_remote_has_init({}, mended);
    assert.deepStrictEqual(mended.asked, ['resources'], 'and it is asked no more');

    // One that has it, one that does not know, docker, an agent that does not say
    for (const engine of [PODMAN, Object.assign({}, PODMAN, {init: null}), {name: 'docker', rootless: null, init: null}, null, undefined]) {
        const remote = remote_make({engine}, () => null);
        await assert_remote_has_init({}, remote);
        assert.deepStrictEqual(remote.asked, []);
    }
});

test('the engine a hello names is kept when it is of its shape, and an agent may leave it out', function () {
    const resources = {hostname: 'vps1', platform: 'Linux 6.8.0', arch: 'x64', node: 'v26.0.0', cpu: {count: 1, model: 'x'}, mem: {total: 1}, disk: {path: '/', total: 1, free: 1}, docker: 'podman 4.9.3', docker_socket: null};
    for (const engine of [undefined, null, PODMAN, {name: 'docker', rootless: null, init: null}]) {
        assert.strictEqual(remote_said_refusal('resources', Object.assign({}, resources, {engine})), null);
    }
    assert.strictEqual(remote_said_refusal('resources', Object.assign({}, resources, {engine: {rootless: true}})), 'resources.engine.name');
    assert.strictEqual(remote_said_refusal('resources', Object.assign({}, resources, {engine: {name: 'podman', rootless: 'yes'}})), 'resources.engine.rootless');
});

// A machine online with these `resources`, whose link answers every call with what `answer` gives,
// and keeps in `asked` what it was asked
function remote_make(resources, answer)
{
    const out = {name: 'vps1', asked: [], state: {phase: 'online', next_call_id: 0, calls: {}, resources}};
    out.state.socket = {destroyed: false, write: function (chunk) {
        const found = /"id":(\d+),"method":"(\w+)"/.exec(Buffer.from(chunk).toString('utf8'));
        if (found !== null) {
            out.asked.push(found[2]);
            setImmediate(() => out.state.calls[found[1]].resolve(answer()));
        }
        return true;
    }};
    return out;
}
