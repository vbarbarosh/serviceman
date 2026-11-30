const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See docker_image_starts_on_the_first_visit_and_sleeps_when_idle.md.
describe('Docker image starts on the first visit and sleeps when idle | stories', function () {

    it('starts nothing when added, starts at the first visit, stops when quiet, starts again', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await service_status(rig, 'vps1', 'remotes')).phase === 'online', 'vps1 dials in');

        // New service: the image on vps1, at its address; the quiet while is two seconds here,
        // where a person would give minutes
        const added = await rig.call('POST', '/api/v1/services', {service: {
            name: 'whoami',
            type: 'docker',
            image: 'demo/whoami',
            remote: 'vps1',
            publish: {host: 'whoami.localhost', port: 8080},
            policy: {stop_after_idle: '2s'},
        }});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        assert.strictEqual((await service_status(rig, 'whoami')).phase, 'stopped');
        assert.deepStrictEqual(containers_of(), {}, 'no container is made before a visit');

        const first = await rig.visit('whoami.localhost', '/hello');
        assert.strictEqual(first.status, 200);
        assert.match(first.body, /^hello from serviceman-whoami at whoami\.localhost\/hello/);
        assert.strictEqual((await service_status(rig, 'whoami')).phase, 'running');
        assert.deepStrictEqual(Object.keys(containers_of()), ['serviceman-whoami']);

        // Nobody visits: the idle clock stops it within its quiet while and the clock's round
        await rig.until(async () => (await service_status(rig, 'whoami')).phase === 'stopped', 'whoami sleeps', 20000);
        assert.strictEqual(containers_of()['serviceman-whoami'].pid, null, 'its container is stopped');
        assert.ok(rig.lines.some(v => /\[service_stop_begin\] service=whoami .*reason="idle for /.test(v)), 'the log says it was quiet');

        const again = await rig.visit('whoami.localhost', '/again');
        assert.strictEqual(again.status, 200);
        assert.match(again.body, /^hello from serviceman-whoami at whoami\.localhost\/again/);
        assert.strictEqual((await service_status(rig, 'whoami')).phase, 'running');
    });

});

// One service or machine as the page's Status reads it
async function service_status(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}

// The stand-in docker's containers, by name: each {pid, …}, pid null once stopped
function containers_of()
{
    if (fs.existsSync(process.env.SERVICEMAN_TEST_STATE) === false) {
        return {};
    }
    return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8')).containers;
}
