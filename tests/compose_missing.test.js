const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./stories/story_rig');
const test = require('node:test');

const COMPOSE = `services:
  web:
    image: demo/shop
    ports:
      - "127.0.0.1::8080"
`;

// Ubuntu's docker.io comes without the Compose plugin: docker then answers of a flag it does not
// know, and none of its lines says what is missing, or what to do
test('an app on a machine whose Docker has no Compose says what to install, on its page and to a visitor', async function (t) {
    const service_note_said = (await import('../src/main/public/service_note_said.js')).default;
    const token = crypto.randomBytes(16).toString('hex');
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token}],
        services: [],
    });
    const machine = rig.machine_start({token, env: {SERVICEMAN_TEST_NO_COMPOSE: 'yes'}});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
    const folder = path.join(machine.dir, 'services', 'shop');
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, 'compose.yaml'), COMPOSE);
    const service = {name: 'shop', type: 'docker', remote: 'vps1', cwd: folder, publish: {host: 'shop.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);

    const wanted = 'Docker on vps1 has no Compose, which shop is run with. On Ubuntu: apt-get install docker-compose-v2; where its Docker is from docker.com: docker-compose-plugin';
    const visit = await rig.visit('shop.localhost', '/');
    assert.strictEqual(visit.status, 502);
    assert.ok(visit.body.includes(wanted), 'the visitor is told');
    assert.ok(visit.body.includes('unknown flag') === false, 'and not in docker\'s words');
    const status = (await rig.call('GET', '/api/v1/status')).body;
    const note = service_note_said(status.services[0], status.remotes[0], Date.now());
    assert.strictEqual(note.text, wanted, 'its page says it');
    assert.deepStrictEqual(note.lines, []);

    // Fetch again meets it as well, before a first start
    const pulled = await rig.call('POST', '/api/v1/services/shop/pull');
    assert.strictEqual(pulled.body.error, wanted);
});
