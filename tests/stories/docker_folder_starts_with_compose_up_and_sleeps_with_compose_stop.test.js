const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// The shop's folder as Finn keeps it: one service, its container named for serviceman
const COMPOSE = `services:
  web:
    image: demo/shop
    container_name: serviceman-shop
    labels:
      serviceman.service: shop
    ports:
      - "127.0.0.1::8080"
    env_file: env
    volumes:
      - ./data:/data
`;

// See docker_folder_starts_with_compose_up_and_sleeps_with_compose_stop.md.
describe('Docker folder starts with compose up and sleeps with compose stop | stories', function () {

    it('keeps only the folder in the config, runs compose up -d at a visit, compose stop when quiet', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const machine = rig.machine_start({token});
        await rig.until(async () => (await service_status(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');
        const folder = path.join(machine.dir, 'services', 'shop');
        fs.mkdirSync(path.join(folder, 'data'), {recursive: true});
        fs.writeFileSync(path.join(folder, 'compose.yaml'), COMPOSE);
        fs.writeFileSync(path.join(folder, 'env'), 'SHOP_TITLE=Finn\n');

        // The quiet while is two seconds here, where a person would give minutes
        const added = await rig.call('POST', '/api/v1/services', {service: {
            name: 'shop',
            type: 'docker',
            remote: 'vps1',
            cwd: folder,
            publish: {host: 'shop.localhost', port: 8080},
            policy: {stop_after_idle: '2s'},
        }});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        const kept = JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services.find(v => v.name === 'shop');
        assert.deepStrictEqual(Object.keys(kept).filter(v => ['image', 'env', 'volumes'].includes(v)), [], 'what runs is in the folder alone');
        assert.strictEqual((await service_status(rig, 'shop')).phase, 'stopped');
        assert.deepStrictEqual(docker_state().containers, {}, 'no container is made before a visit');

        const up = `compose -f ${folder}/compose.yaml up -d`;
        const first = await rig.visit('shop.localhost', '/hello');
        assert.strictEqual(first.status, 200);
        assert.match(first.body, /^hello from serviceman-shop at shop\.localhost\/hello/);
        assert.ok(docker_state().commands.includes(up), 'the first visit runs docker compose up -d in the folder');

        await rig.until(async () => (await service_status(rig, 'shop')).phase === 'stopped', 'shop sleeps', 20000);
        assert.ok(docker_state().commands.includes(`compose -f ${folder}/compose.yaml stop --timeout 10`), 'quiet, docker compose stop runs there');
        assert.strictEqual(docker_state().containers['serviceman-shop'].pid, null, 'its container is stopped, and kept');

        const again = await rig.visit('shop.localhost', '/again');
        assert.strictEqual(again.status, 200);
        assert.match(again.body, /^hello from serviceman-shop at shop\.localhost\/again/);
        assert.strictEqual(docker_state().commands.filter(v => v === up).length, 2, 'the next visit runs it again');
    });

});

// One service or machine as the page's Status reads it
async function service_status(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}

// The stand-in docker's containers by name, each {pid, …}, pid null once stopped, and every
// command it was asked to run
function docker_state()
{
    if (fs.existsSync(process.env.SERVICEMAN_TEST_STATE) === false) {
        return {containers: {}, commands: []};
    }
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8'));
}
