const agent_device_open = require('../../src/agent/src/agent_device_open');
const assert = require('assert');
const card_make = require('../card_make');
const component_drive = require('../component_drive');
const component_from_file = require('../component_from_file');
const crypto = require('crypto');
const events = require('events');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const kvm_stand_in = require('../kvm_stand_in');
const net = require('net');
const os = require('os');
const path = require('path');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {createSSRApp} = require('vue');
const {describe, it} = require('node:test');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');
const USER = os.userInfo().username;

// The app behind the page: it looks for a card once, as it starts, and says what it draws on
function app_of(title)
{
    return `#!/usr/bin/env node
const fs = require('fs');
let on = 'the processor';
try {
    fs.accessSync('/dev/dri/renderD128', fs.constants.R_OK | fs.constants.W_OK);
    on = 'the video card';
}
catch {
}
require('http').createServer((req, res) => res.end(${JSON.stringify(`${title} on `)} + on)).listen(Number(process.env.PORT), '0.0.0.0');
`;
}

// See drawing_app_uses_the_video_card_where_its_machine_has_one.md.
describe('Drawing app uses the video card where its machine has one | stories', function () {

    it('goes up where there is none or it is closed, draws on it once a press opened it, and outlives it', {skip: (process.getuid() === 0) ? 'root opens a closed card all the same' : false}, async function (t) {
        const tokens = {vps1: crypto.randomBytes(16).toString('hex'), desktop: crypto.randomBytes(16).toString('hex')};
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: ['vps1', 'desktop'].map(v => ({name: v, token: tokens[v]})),
            services: [],
        });

        // The card of the desktop is a folder with files nobody may open; the root half that opens them,
        // and its udev, stand in for root's own
        const card = card_make(path.join(rig.dir, 'desktop.card'), {renderD128: {driver: 'amdgpu', mode: 0}});
        const socket_file = await root_half(t, rig.dir, card);
        rig.machine_start({token: tokens.vps1, env: kvm_stand_in('/nowhere/kvm', path.join(rig.dir, 'vps1.card'))});
        rig.machine_start({token: tokens.desktop, env: Object.assign({SERVICEMAN_ROOT_SOCKET: socket_file}, kvm_stand_in('/nowhere/kvm', card))});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both dial in');

        const up = await zip_sent(rig, 'drawing', app_of('A cat'), 'vps1', '&devices=gpu');
        assert.deepStrictEqual([up.status, up.body.devices, await page_of(rig, 'drawing')], [201, ['gpu'], 'A cat on the processor'], JSON.stringify(up.body));
        const moved = await rig.call('POST', '/api/v1/services/drawing/move', {to: 'desktop'});
        assert.strictEqual(moved.status, 200, JSON.stringify(moved.body));
        await rig.until(async () => (await service_of(rig, 'drawing')).instances.some(v => (v.remote === 'desktop') && (v.phase === 'running')), 'it runs on the desktop');
        assert.strictEqual(await page_of(rig, 'drawing'), 'A cat on the processor');

        // The press on the machine's page, and the page after it; what draws meanwhile goes on
        assert.strictEqual(await page_said(rig), 'Video card /dev/dri/renderD128 closed to apps · Open it · By hand');
        const opened = await rig.call('POST', '/api/v1/remotes/desktop/devices/open', {device: 'gpu'});
        assert.deepStrictEqual([opened.status, opened.body], [200, {remote: 'desktop', devices: {gpu: 'open'}}]);
        assert.strictEqual(await page_said(rig), 'Video card /dev/dri/renderD128 open to apps');
        assert.strictEqual(await page_of(rig, 'drawing'), 'A cat on the processor');
        await asleep(rig, 'drawing');
        assert.strictEqual(await page_of(rig, 'drawing'), 'A cat on the video card');

        // What did not ask has none of it
        const recipes = await zip_sent(rig, 'recipes', app_of('A cake'), 'desktop', '');
        assert.deepStrictEqual([recipes.status, recipes.body.devices, await page_of(rig, 'recipes')], [201, [], 'A cake on the processor']);

        // Its next version asks, and has it; taken off on its page, the one after does without
        const photo = await zip_sent(rig, 'recipes', app_of('A cake off a photo'), 'desktop', '&devices=gpu');
        assert.deepStrictEqual([photo.status, photo.body.devices, await page_of(rig, 'recipes')], [200, ['gpu'], 'A cake off a photo on the video card']);
        await card_taken_off(rig, 'recipes');
        const later = await zip_sent(rig, 'recipes', app_of('A pie off a photo'), 'desktop', '&devices=gpu');
        assert.deepStrictEqual([later.status, later.body.devices, await page_of(rig, 'recipes')], [200, [], 'A pie off a photo on the processor']);

        await asleep(rig, 'drawing');
        card_make(card, {});
        assert.strictEqual(await page_of(rig, 'drawing'), 'A cat on the processor', 'the card is out, and it starts');
    });

});

// The root half of the desktop, on a socket as the installed one, whose udevadm gives the card to the
// agent's user
async function root_half(t, dir, card)
{
    const socket_file = path.join(dir, 'root.sock');
    fs.mkdirSync(path.join(card, 'usr', 'bin'), {recursive: true});
    fs.writeFileSync(path.join(card, 'usr', 'bin', 'udevadm'), `#!/bin/sh\nif [ "$1" = trigger ]; then chmod 600 '${card}'/dev/dri/renderD*; fi\n`, {mode: 0o755});
    const server = net.createServer(function (socket) {
        socket.on('error', () => null);
        socket.once('data', async function (chunk) {
            const {method, params} = JSON.parse(chunk);
            if (['gpu_open', 'ping'].includes(method) === false) {
                socket.end(`${JSON.stringify({type: 'reply', ok: false, error: `the root agent knows nothing called ${JSON.stringify(method)}`})}\n`);
                return;
            }
            const value = (method === 'gpu_open') ? await agent_device_open({security_root_dir: card}, USER, params) : {};
            socket.end(`${JSON.stringify({type: 'reply', ok: true, value})}\n`);
        });
    });
    server.listen(socket_file);
    await events.once(server, 'listening');
    t.after(() => server.close());
    return socket_file;
}

// curl -T <name>.zip, as the coding agent sends it
async function zip_sent(rig, name, program, remote, more)
{
    const answer = await fetch_host({
        port: rig.control_port,
        host: 'serviceman.localhost',
        method: 'PUT',
        path: `/api/v1/apps/${name}/folder?remote=${remote}&image=node:26-alpine${more}`,
        body: zip_bytes([{name: 'bin/run', bytes: Buffer.from(program), mode: 0o755}]),
    });
    return {status: answer.status, body: JSON.parse(answer.body)};
}

async function page_of(rig, name)
{
    return (await rig.visit(`${name}.localhost`, '/')).body;
}

async function service_of(rig, name)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => (v.name === name));
}

// The tick of the card taken off in the app's Settings, and Save, as the page sends it
async function card_taken_off(rig, name)
{
    const original = JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services.find(v => (v.name === name));
    const form = component_drive(await component_from_file('service_form.js', 'service_form'), {original, defaults: {}, names: [], remotes: [], tied: [], stands: 'served', start: ''});
    form.draft.devices = form.draft.devices.filter(v => (v !== 'gpu'));
    const saved = await rig.call('PUT', `/api/v1/services/${name}`, {service: form.entry_of(form.m)});
    assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
}

// Put to sleep, as Stop does
async function asleep(rig, name)
{
    assert.strictEqual((await rig.call('POST', `/api/v1/services/${name}/stop`)).status, 202);
    await rig.until(async () => (await service_of(rig, name)).instances.every(v => (v.phase === 'stopped')), `${name} sleeps`);
}

// What the page of the desktop says of its card, drawn from the status as the browser gets it
async function page_said(rig)
{
    const view = (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => (v.name === 'desktop'));
    const html = await renderToString(createSSRApp((await import(path.join(PUBLIC, 'remote_device.js'))).default, {view, device: 'gpu'}));
    return html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
