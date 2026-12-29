const app_folder_rig = require('./app_folder_rig');
const assert = require('assert');
const docker_probe = require('../src/main/src/helpers/docker_probe');
const free_port = require('./free_port');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

// Says what `secrets TOKEN` prints where it runs, and the folder it runs in
const PROGRAM = `#!/usr/bin/env node
const child_process = require('child_process');
const path = require('path');
require('http').createServer(function (req, res) {
    const said = child_process.spawnSync('secrets', ['TOKEN'], {encoding: 'utf8'});
    const token = (said.error === undefined) ? ((said.status === 0) ? said.stdout.trim() : 'no such secret') : 'no secrets here';
    res.end(path.basename(process.cwd()) + ': ' + token);
}).listen(Number(process.env.PORT), '0.0.0.0');
`;
const NOTES = [app_folder_rig.file('bin/run', PROGRAM, 0o755)];

test('the first secret of an app in an image reaches it, and another value needs no new container', async function (t) {
    const rig = await app_folder_rig(t);
    assert.strictEqual((await rig.put('notes', NOTES)).status, 201);
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'notes: no secrets here']);
    const first = made(rig, 'notes');

    assert.deepStrictEqual(await secret_save(rig, 'notes', 'one'), [200, 'notes: one']);
    const second = made(rig, 'notes');
    assert.notStrictEqual(second, first, 'its container is another one');

    // The file is mounted by now, and what is written in it is there at once
    assert.deepStrictEqual(await secret_save(rig, 'notes', 'two'), [200, 'notes: two']);
    assert.strictEqual((await rig.put('notes', NOTES)).status, 200, 'a new version of its folder');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'notes: two']);
    assert.strictEqual(made(rig, 'notes'), second, 'the same container through all of that');
});

test('the last secret taken away is in no container and in no file of the machine', async function (t) {
    // One straight on the machine listens on the port its config says
    const rig = await app_folder_rig(t, {services: [program('plain', {image: undefined, publish: {host: 'plain.localhost', port: await free_port()}})]});
    await rig.put('notes', NOTES);
    program_put(rig, 'plain');
    for (const name of ['notes', 'plain']) {
        const file = path.join(rig.dir, 'vps1', 'secrets', `${name}.tsv`);
        assert.deepStrictEqual(await secret_save(rig, name, 'one'), [200, `${name}: one`]);
        assert.strictEqual(fs.readFileSync(file, 'utf8'), 'TOKEN\tone\n');

        assert.deepStrictEqual(await secret_save(rig, name, ''), [200, `${name}: no secrets here`]);
        assert.strictEqual(fs.existsSync(file), false, `${name}: its file is gone`);
    }
});

test('a program in an image follows its folder and its user', async function (t) {
    const rig = await app_folder_rig(t, {services: [program('notes', {cwd: 'one'})]});
    program_put(rig, 'one');
    program_put(rig, 'two');
    assert.deepStrictEqual(await rig.page_of('notes'), [200, 'one: no secrets here']);
    const own = rig.containers()['serviceman-notes'].user;
    assert.strictEqual(own, `${process.getuid()}:${process.getgid()}`);

    assert.deepStrictEqual(await definition_save(rig, program('notes', {cwd: 'two'})), [200, 'two: no secrets here']);
    await definition_save(rig, program('notes', {cwd: 'two', user: 'node:node'}));
    assert.strictEqual(rig.containers()['serviceman-notes'].user, 'node:node');
    await definition_save(rig, program('notes', {cwd: 'two'}));
    assert.strictEqual(rig.containers()['serviceman-notes'].user, own);
});

// What a serviceman that starts again finds running (docker_probe)
test('a container that is right is adopted as it is, one from before its first secret is not', async function (t) {
    const rig = await app_folder_rig(t, {services: [program('notes'), program('site', {type: 'docker', image: 'demo/site', command: undefined, cwd: undefined})]});
    program_put(rig, 'notes');
    await rig.page_of('site');
    await secret_save(rig, 'notes', 'one');
    assert.deepStrictEqual([await adopted(rig, 'notes'), await adopted(rig, 'site')], [true, true]);

    // A docker service reads no secrets: one written down for it changes nothing
    await rig.call('POST', '/api/v1/secrets', {service: 'site', name: 'TOKEN', value: 'one'});
    assert.strictEqual(await adopted(rig, 'site'), true);

    await rig.call('POST', '/api/v1/secrets', {service: 'notes', name: 'TOKEN', value: ''});
    assert.strictEqual(await adopted(rig, 'notes'), false, 'its secrets are still mounted in it');
    await restarted(rig, 'notes');
    assert.strictEqual(await adopted(rig, 'notes'), true);
    await rig.call('POST', '/api/v1/secrets', {service: 'notes', name: 'TOKEN', value: 'two'});
    assert.strictEqual(await adopted(rig, 'notes'), false, 'it was made without');
});

// A program as the config has it: in an image, in the folder of its name, unless `more` says otherwise
function program(name, more)
{
    return Object.assign({name, type: 'shell', remotes: ['vps1'], image: 'node:26-alpine', command: 'bin/run', cwd: name, publish: {host: `${name}.localhost`, port: 8080}}, more);
}

// The folder of a program on vps1, as its owner has it there
function program_put(rig, name)
{
    fs.mkdirSync(path.join(rig.folder_of(name), 'bin'), {recursive: true});
    fs.writeFileSync(path.join(rig.folder_of(name), 'bin/run'), PROGRAM, {mode: 0o755});
}

// Save and restart on its page, and what the next visitor gets
async function secret_save(rig, name, value)
{
    assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {service: name, name: 'TOKEN', value})).status, 200);
    return await restarted(rig, name);
}

async function definition_save(rig, service)
{
    assert.strictEqual((await rig.call('PUT', `/api/v1/services/${service.name}`, {service})).status, 200);
    return await restarted(rig, service.name);
}

async function restarted(rig, name)
{
    assert.strictEqual((await rig.call('POST', `/api/v1/services/${name}/restart`)).status, 202);
    return await rig.page_of(name);
}

async function adopted(rig, name)
{
    const upstream = await docker_probe(rig.app, rig.app.remote_by_name.vps1, rig.app.service_by_name[name], 1);
    return upstream !== null;
}

// Which container it is: the port docker picked when it was made
function made(rig, name)
{
    return rig.containers()[`serviceman-${name}`].host_port;
}
