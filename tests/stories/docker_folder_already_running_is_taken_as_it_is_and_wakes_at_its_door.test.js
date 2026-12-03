const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const DOCKER_BIN = path.join(__dirname, '..', 'bin', 'docker');

// The echo app's folder as Gus keeps it: nothing in it is written for serviceman
const COMPOSE = `services:
  web:
    image: docker.io/traefik/whoami
    ports:
      - "127.0.0.1:18080:80"
`;

// See docker_folder_already_running_is_taken_as_it_is_and_wakes_at_its_door.md.
describe('Docker folder already running is taken as it is and wakes at its door | stories', function () {

    it('takes the running container compose named, sleeps it when quiet, and its machine wakes it with serviceman stopped', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const vps1 = rig.machine_start({token, env: {SERVICEMAN_HTTP_SOCKET_MODE: '0600'}});
        await rig.until(async () => (await status_of(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');
        const folder = path.join(vps1.dir, 'echo');
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, 'docker-compose.yml'), COMPOSE);
        const up = `compose --project-directory ${folder} up -d`;
        // Gus started it there himself
        child_process.execFileSync(DOCKER_BIN, up.split(' '), {stdio: 'ignore'});

        // Added by hand; the quiet while is two seconds here, where a person would give minutes
        const added = await rig.call('POST', '/api/v1/services', {service: {
            name: 'echo',
            type: 'docker',
            remote: 'vps1',
            cwd: folder,
            publish: {host: 'echo.example.com', port: 80},
            policy: {stop_after_idle: '2s'},
        }});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        assert.strictEqual((await status_of(rig, 'echo')).phase, 'running', 'taken as it runs');
        const door_rules = await rig.call('PUT', '/api/v1/remotes/vps1', {remote: {name: 'vps1', token, inbound: {'echo.example.com': 'echo'}}});
        assert.strictEqual(door_rules.status, 200, JSON.stringify(door_rules.body));

        const first = await rig.visit('echo.example.com', '/');
        assert.strictEqual(first.status, 200);
        assert.match(first.body, /^hello from echo-web-1 at echo\.example\.com\//);
        assert.strictEqual(docker_state().commands.filter(v => v === up).length, 1, 'serviceman started nothing: the one up -d is Gus\'s');

        await rig.until(async () => (await status_of(rig, 'echo')).phase === 'stopped', 'echo sleeps', 20000);
        assert.ok(docker_state().commands.includes(`compose --project-directory ${folder} stop --timeout 10`), 'quiet, docker compose stop runs there');

        // The laptop is closed
        await rig.serviceman_stop();
        const woken = await visit_door(vps1, 'echo.example.com', '/today');
        assert.strictEqual(woken.status, 200);
        assert.match(woken.body, /^hello from echo-web-1 at echo\.example\.com\/today/);
        assert.strictEqual(docker_state().commands.filter(v => v === up).length, 2, 'the door ran docker compose up -d in the folder');
    });

});

// One service or machine as the page's Status reads it
async function status_of(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}

// A visitor's request at a machine's own door, by the name it answers
function visit_door(machine, host, url_path)
{
    return fetch_host({socket: path.join(machine.dir, 'http.sock'), host, path: url_path, token: null});
}

// The stand-in docker's containers by name and every command it was asked to run
function docker_state()
{
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8'));
}
