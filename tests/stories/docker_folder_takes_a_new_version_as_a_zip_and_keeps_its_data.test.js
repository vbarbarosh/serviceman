const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

function compose_of(image)
{
    return `services:\n  web:\n    image: ${image}\n    ports:\n      - "127.0.0.1::8080"\n    volumes:\n      - ./data:/data\n`;
}

// See docker_folder_takes_a_new_version_as_a_zip_and_keeps_its_data.md.
describe('Docker folder takes a new version as a zip and keeps its data | stories', function () {

    it('replaces all but data/, runs docker compose up -d again, and keeps the posts', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const machine = rig.machine_start({token});
        await rig.until(async () => (await status_of(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');
        const folder = path.join(machine.dir, 'services', 'blog');
        fs.mkdirSync(path.join(folder, 'data'), {recursive: true});
        fs.writeFileSync(path.join(folder, 'compose.yaml'), compose_of('demo/blog:1'));
        fs.writeFileSync(path.join(folder, 'data', 'posts.txt'), 'hello, world\n');
        const added = await rig.call('POST', '/api/v1/services', {service: {name: 'blog', type: 'docker', remote: 'vps1', cwd: folder, publish: {host: 'blog.localhost', port: 8080}}});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        assert.strictEqual((await rig.visit('blog.localhost', '/')).status, 200);

        const zip = zip_bytes([
            {name: 'blog/', bytes: null},
            {name: 'blog/compose.yaml', bytes: Buffer.from(compose_of('demo/blog:2'))},
            {name: 'blog/data/', bytes: null},
            {name: 'blog/data/posts.txt', bytes: Buffer.from('a draft from the laptop\n')},
        ]);
        const sent = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/services/blog/zip', body: zip});
        assert.strictEqual(sent.status, 200, sent.body);
        assert.deepStrictEqual([JSON.parse(sent.body).data_files, JSON.parse(sent.body).files], [1, 1], 'the zip\'s own data/ is left out, and counted');

        assert.match(fs.readFileSync(path.join(folder, 'compose.yaml'), 'utf8'), /demo\/blog:2/, 'the new version is in place');
        assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'posts.txt'), 'utf8'), 'hello, world\n', 'her posts are as they were');
        const up = `compose --project-directory ${folder} up -d`;
        assert.strictEqual(docker_state().commands.filter(v => v === up).length, 2, 'docker compose up -d runs again on the new version');
        assert.ok(docker_state().commands.includes(`compose --project-directory ${folder} stop --timeout 10`), 'it was stopped first');
        assert.strictEqual((await rig.visit('blog.localhost', '/after')).status, 200);
    });

});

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
