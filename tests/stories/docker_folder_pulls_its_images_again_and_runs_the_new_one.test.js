const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See docker_folder_pulls_its_images_again_and_runs_the_new_one.md.
describe('Docker folder pulls its images again and runs the new one | stories', function () {

    it('runs docker compose pull there, and docker compose up -d makes the container again from the new image', async function (t) {
        // The stand-in brings a newer image under a name with "moved" in it at every pull
        const {rig, folder} = await wiki_open(t, 'demo/wiki-moved:latest');
        const before = docker_state().containers['wiki-web-1'].image_id;
        await pull_again(rig);
        const commands = docker_state().commands;
        const pull_at = commands.indexOf(`compose --project-directory ${folder} pull`);
        assert.ok(pull_at >= 0, 'docker compose pull runs in the folder');
        assert.ok(commands.indexOf(`compose --project-directory ${folder} stop --timeout 10`, pull_at) > pull_at, 'the wiki is stopped for the new image');
        assert.ok(commands.lastIndexOf(`compose --project-directory ${folder} up -d`) > pull_at, 'and docker compose up -d makes it again');
        assert.notStrictEqual(docker_state().containers['wiki-web-1'].image_id, before, 'its container is made from the new image');
        assert.strictEqual((await status_of(rig, 'wiki')).phase, 'running');
        assert.strictEqual((await rig.visit('wiki.localhost', '/after')).status, 200);
    });

    it('stops nothing when nothing newer came down', async function (t) {
        const {rig, folder} = await wiki_open(t, 'demo/wiki:latest');
        await pull_again(rig);
        assert.ok(docker_state().commands.includes(`compose --project-directory ${folder} pull`));
        assert.strictEqual(docker_state().commands.some(v => v.startsWith(`compose --project-directory ${folder} stop`)), false);
        assert.strictEqual((await status_of(rig, 'wiki')).phase, 'running');
    });

});

// Juno's wiki as a folder on vps1 whose compose.yaml runs `image`, opened once
async function wiki_open(t, image)
{
    const token = crypto.randomBytes(16).toString('hex');
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token}],
        services: [],
    });
    const machine = rig.machine_start({token});
    await rig.until(async () => (await status_of(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');
    const folder = path.join(machine.dir, 'services', 'wiki');
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, 'compose.yaml'), `services:\n  web:\n    image: ${image}\n    ports:\n      - "127.0.0.1::8080"\n`);
    const added = await rig.call('POST', '/api/v1/services', {service: {name: 'wiki', type: 'docker', remote: 'vps1', cwd: folder, publish: {host: 'wiki.localhost', port: 8080}}});
    assert.strictEqual(added.status, 200, JSON.stringify(added.body));
    assert.strictEqual((await rig.visit('wiki.localhost', '/')).status, 200);
    return {rig, folder};
}

// Pull its images again, as the page's menu asks it, until the page no longer says it is pulling
async function pull_again(rig)
{
    const asked = await rig.call('POST', '/api/v1/services/wiki/pull');
    assert.strictEqual(asked.status, 202, JSON.stringify(asked.body));
    await rig.until(async () => (await status_of(rig, 'wiki')).doing === null, 'the pull ends');
}

// One service or machine as the page's Status reads it
async function status_of(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}

// The stand-in docker's containers by name and every command it was asked to run
function docker_state()
{
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8'));
}
