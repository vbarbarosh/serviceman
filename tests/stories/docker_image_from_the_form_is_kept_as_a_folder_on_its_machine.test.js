const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See docker_image_from_the_form_is_kept_as_a_folder_on_its_machine.md.
describe('Docker image from the form is kept as a folder on its machine | stories', function () {

    it('writes compose.yaml, env and data/ on the machine, keeps the folder in the config, and runs docker compose up -d there', async function (t) {
        const compose_from_image = (await import('../../src/main/public/compose_from_image.js')).default;
        const tar_blob = (await import('../../src/main/public/tar_blob.js')).default;
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const machine = rig.machine_start({token});
        await rig.until(async () => (await status_of(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');

        // Create, as the page does it: the folder is made, its files go as one tar through
        // the File Manager's upload, then the service is added with the folder as its cwd
        const folder = path.join(machine.dir, 'services', 'grafana');
        const model = {name: 'grafana', image: 'grafana/grafana:11.2.0', port: '3000', init: true, network: '', env: [{name: 'GF_SECURITY_ADMIN_USER', value: 'ivy'}], volumes: [{source: '', target: '/var/lib/grafana', readonly: false}]};
        const items = compose_from_image(model).map(v => (v.dir === true) ? {path: v.path, dir: true} : {path: v.path, mode: 0o644, mtime_s: 0, bytes: new TextEncoder().encode(v.text)});
        assert.strictEqual((await rig.call('POST', '/api/v1/remotes/vps1/fs/mkdir', {path: folder})).status, 200);
        const tar = Buffer.from(await tar_blob(items).arrayBuffer());
        const sent = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'POST', path: `/api/v1/remotes/vps1/fs/upload/tar?dir=${encodeURIComponent(folder)}`, body: tar});
        assert.ok(sent.status < 300, sent.body);
        const added = await rig.call('POST', '/api/v1/services', {service: {name: 'grafana', type: 'docker', remote: 'vps1', publish: {host: 'grafana.localhost', port: 3000}, cwd: folder}});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));

        const compose = fs.readFileSync(path.join(folder, 'compose.yaml'), 'utf8');
        assert.match(compose, /image: "grafana\/grafana:11\.2\.0"/);
        assert.match(compose, /- "127\.0\.0\.1::3000"/, 'on a port of the machine\'s loopback, as docker run had it');
        assert.match(compose, /env_file: env/);
        assert.match(compose, /- "\.\/data\/var-lib-grafana:\/var\/lib\/grafana"/);
        assert.strictEqual(fs.readFileSync(path.join(folder, 'env'), 'utf8'), 'GF_SECURITY_ADMIN_USER="ivy"\n');
        assert.ok(fs.statSync(path.join(folder, 'data', 'var-lib-grafana')).isDirectory(), 'what it keeps has its folder, made as hers');

        assert.strictEqual((await rig.visit('grafana.localhost', '/')).status, 200);
        assert.ok(docker_state().commands.includes(`compose --project-directory ${folder} up -d`), 'docker compose up -d runs in the folder');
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
