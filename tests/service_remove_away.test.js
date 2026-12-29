const assert = require('assert');
const free_port = require('./free_port');
const fs = require('fs');
const os = require('os');
const path = require('path');
const story_rig = require('./stories/story_rig');
const test = require('node:test');

const NO_DOCKER = 'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?';
const TOKEN = '0123456789abcdef0123456789abcdef';

// The laptop is closed, and an app that ran on it is not wanted any more. Before, Remove was
// answered "serviceman broke on this request", the app stayed on the page, and so did every save
// after it fail, whatever it was about, until the laptop was back.
test('an app that runs on a machine that is away is removed, and the saves after it go through', async function (t) {
    const {rig, machine} = await laptop_start(t, {});
    await visited(rig, 'tasks');
    machine.process.kill('SIGKILL');
    await rig.until(() => rig.lines.some(v => /\[remote_service_lost\] service=tasks /.test(v)), 'the laptop is gone');

    const removed = await rig.call('DELETE', '/api/v1/services/tasks');
    assert.strictEqual(removed.status, 200, JSON.stringify(removed.body).slice(0, 400));
    assert.deepStrictEqual(removed.body.notes, ['tasks: removed from the config — left on its machine as it is: remote laptop is offline — its agent is not dialled in']);
    assert.deepStrictEqual(await names(rig), ['whoami']);

    const added = await rig.call('POST', '/api/v1/services', {service: {name: 'router', type: 'external', publish: {host: 'router.localhost'}, upstream: 'http://127.0.0.1:9'}});
    assert.strictEqual(added.status, 200, JSON.stringify(added.body).slice(0, 400));
    assert.deepStrictEqual(await names(rig), ['whoami', 'router']);
});

// Under a new name it would be started a second time once the laptop is back, beside the one
// that still runs there under the old one
test('an app that runs on a machine that is away keeps its name until the machine is back', async function (t) {
    const {rig, machine, tasks} = await laptop_start(t, {});
    await visited(rig, 'tasks');
    machine.process.kill('SIGKILL');
    await rig.until(() => rig.lines.some(v => /\[remote_service_lost\] service=tasks /.test(v)), 'the laptop is gone');

    const renamed = await rig.call('PUT', '/api/v1/services/tasks', {service: Object.assign({}, tasks, {name: 'todo'})});
    assert.strictEqual(renamed.status, 409, JSON.stringify(renamed.body).slice(0, 400));
    assert.strictEqual(renamed.body.error, 'laptop is not connected, and tasks runs there: rename it once laptop is back');
    assert.deepStrictEqual(await names(rig), ['whoami', 'tasks']);
    assert.strictEqual((await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'tasks').phase, 'lost');
});

// The laptop is on and its docker is not: what cannot be stopped there is in nobody's way here
test('an app whose docker does not answer is removed or renamed, and what it left is said', async function (t) {
    const {rig} = await laptop_start(t, {image: 'demo/tasks', cwd: os.tmpdir()});
    await visited(rig, 'tasks');
    await visited(rig, 'whoami');
    fs.writeFileSync(`${process.env.SERVICEMAN_TEST_STATE}.down`, '');

    const renamed = await rig.call('PUT', '/api/v1/services/whoami', {service: Object.assign({}, whoami(), {name: 'who'})});
    assert.strictEqual(renamed.status, 200, JSON.stringify(renamed.body).slice(0, 400));
    assert.ok(renamed.body.notes.includes(`whoami: renamed to who — left on its machine as it is: docker stop failed: ${NO_DOCKER}`), renamed.body.notes.join('\n'));

    const removed = await rig.call('DELETE', '/api/v1/services/tasks');
    assert.strictEqual(removed.status, 200, JSON.stringify(removed.body).slice(0, 400));
    assert.deepStrictEqual(removed.body.notes, [`tasks: removed from the config — left on its machine as it is: docker stop failed: ${NO_DOCKER}`]);
    assert.deepStrictEqual(await names(rig), ['who']);
});

// serviceman with a laptop dialled in, a program on it, tasks, and a container, whoami
async function laptop_start(t, more)
{
    const port = await free_port();
    const page = `require('http').createServer((req, res) => res.end('hello')).listen(${port}, '127.0.0.1')`;
    const tasks = Object.assign({name: 'tasks', type: 'shell', remote: 'laptop', publish: {host: 'tasks.localhost', port}, command: `exec ${process.execPath} -e "${page}"`}, more);
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'laptop', token: TOKEN}],
        services: [whoami(), tasks],
    });
    const machine = rig.machine_start({token: TOKEN});
    await rig.until(() => rig.lines.some(v => /\[remote_online\] /.test(v)), 'the laptop dials in');
    return {rig, machine, tasks};
}

function whoami()
{
    return {name: 'whoami', type: 'docker', remote: 'laptop', image: 'demo/whoami', publish: {host: 'whoami.localhost', port: 8080}};
}

// Up, as a visitor has it: the page is opened until it answers
async function visited(rig, name)
{
    await rig.until(async () => (await rig.visit(`${name}.localhost`, '/')).status === 200, `${name} answers`);
}

async function names(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.map(v => v.name);
}
