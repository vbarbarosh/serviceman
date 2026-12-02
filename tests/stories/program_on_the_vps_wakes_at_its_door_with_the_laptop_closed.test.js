const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// The notes app: an answer on the port it is given, saying where it runs
const NOTES_JS = `require('http').createServer(function (req, res) {
    res.end('notes at ' + req.headers.host + req.url + ' from ' + process.cwd() + '\\n');
}).listen(Number(process.argv[2]), '127.0.0.1');
`;

// See program_on_the_vps_wakes_at_its_door_with_the_laptop_closed.md.
describe('Program on the VPS wakes at its door with the laptop closed | stories', function () {

    it('starts at the first visit, sleeps when quiet, and its machine wakes it with serviceman stopped', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const vps1 = rig.machine_start({token, env: {SERVICEMAN_HTTP_SOCKET_MODE: '0600'}});
        await rig.until(async () => (await status_of(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');
        const folder = path.join(rig.dir, 'notes');
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, 'notes.js'), NOTES_JS);
        // A port free on the computer the test runs on; the quiet while is two seconds here,
        // where a person would give minutes
        const port = await free_port();

        const added = await rig.call('POST', '/api/v1/services', {service: {
            name: 'notes',
            type: 'shell',
            remote: 'vps1',
            command: `node notes.js ${port}`,
            cwd: folder,
            publish: {host: 'notes.example.com', port},
            policy: {stop_after_idle: '2s'},
        }});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        // vps1 answers the name at its own door, as the page's door rules write it
        const door_rules = await rig.call('PUT', '/api/v1/remotes/vps1', {remote: {name: 'vps1', token, inbound: {'notes.example.com': 'notes'}}});
        assert.strictEqual(door_rules.status, 200, JSON.stringify(door_rules.body));

        const first = await visit_door(vps1, 'notes.example.com', '/');
        assert.strictEqual(first.status, 200);
        assert.strictEqual(first.body, `notes at notes.example.com/ from ${folder}\n`);
        await rig.until(async () => (await status_of(rig, 'notes')).phase === 'stopped', 'notes sleeps', 20000);

        // The laptop is closed
        await rig.serviceman_stop();
        const woken = await visit_door(vps1, 'notes.example.com', '/today');
        assert.strictEqual(woken.status, 200);
        assert.strictEqual(woken.body, `notes at notes.example.com/today from ${folder}\n`);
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
