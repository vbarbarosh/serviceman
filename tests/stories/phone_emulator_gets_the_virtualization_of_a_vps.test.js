const agent_device_open = require('../../src/agent/src/agent_device_open');
const assert = require('assert');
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

// The emulator behind the page: what it says is whether it may use the virtualization
function app_of(title)
{
    return `#!/usr/bin/env node
const fs = require('fs');
require('http').createServer(function (req, res) {
    let said = 'virtualized';
    try {
        fs.accessSync('/dev/kvm', fs.constants.R_OK | fs.constants.W_OK);
    }
    catch (error) {
        said = error.code;
    }
    res.end(${JSON.stringify(`${title}: `)} + said);
}).listen(Number(process.env.PORT), '0.0.0.0');
`;
}

// See phone_emulator_gets_the_virtualization_of_a_vps.md.
describe('Phone emulator gets the virtualization of a VPS | stories', function () {

    it('refuses a machine that has none or keeps it closed, opens it with a press, and gives it to the app that asked', {skip: (process.getuid() === 0) ? 'root opens a closed device all the same' : false}, async function (t) {
        const tokens = {vps1: crypto.randomBytes(16).toString('hex'), vps2: crypto.randomBytes(16).toString('hex')};
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: ['vps1', 'vps2'].map(v => ({name: v, token: tokens[v]})),
            services: [],
        });

        // The device of vps1 is a file nobody may open; the root half that opens it, and its udev,
        // stand in for root's own
        const kvm = path.join(rig.dir, 'vps1.kvm');
        fs.writeFileSync(kvm, '');
        fs.chmodSync(kvm, 0);
        const socket_file = await root_half(t, rig.dir, kvm);
        rig.machine_start({token: tokens.vps1, env: Object.assign({SERVICEMAN_ROOT_SOCKET: socket_file}, kvm_stand_in(kvm))});
        rig.machine_start({token: tokens.vps2, env: kvm_stand_in(path.join(rig.dir, 'vps2.kvm'))});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both dial in');

        const nowhere = await zip_sent(rig, 'phone', app_of('Pixel'), 'vps2', '&devices=/dev/kvm');
        assert.deepStrictEqual([nowhere.status, nowhere.body.step, nowhere.body.error], [409, 'check', 'vps2 has no /dev/kvm']);
        const closed = await zip_sent(rig, 'phone', app_of('Pixel'), 'vps1', '&devices=/dev/kvm');
        assert.deepStrictEqual([closed.status, closed.body.error], [409, `vps1 keeps /dev/kvm closed to ${USER}, who runs its agent: the page of vps1 opens it, or says how`]);
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services, [], 'neither left anything');

        // The press on the machine's page, and the page and the status after it
        assert.strictEqual(await page_said(rig), 'Virtualization /dev/kvm closed to apps · Open it · By hand');
        const opened = await rig.call('POST', '/api/v1/remotes/vps1/devices/open', {device: '/dev/kvm'});
        assert.deepStrictEqual([opened.status, opened.body], [200, {remote: 'vps1', devices: {'/dev/kvm': 'open', gpu: 'none'}}]);
        assert.strictEqual(await page_said(rig), 'Virtualization /dev/kvm open to apps');

        const up = await zip_sent(rig, 'phone', app_of('Pixel'), 'vps1', '&devices=/dev/kvm');
        assert.deepStrictEqual([up.status, up.body.devices], [201, ['/dev/kvm']], JSON.stringify(up.body));
        assert.strictEqual((await rig.visit('phone.localhost', '/')).body, 'Pixel: virtualized');
        const next = await zip_sent(rig, 'phone', app_of('Pixel 2'), 'vps1', '');
        assert.deepStrictEqual([next.status, next.body.devices, (await rig.visit('phone.localhost', '/')).body], [200, ['/dev/kvm'], 'Pixel 2: virtualized']);

        // What did not ask has none of it, and the phone does not go where it could not run
        const recipes = await zip_sent(rig, 'recipes', app_of('Recipes'), 'vps1', '');
        assert.deepStrictEqual([recipes.status, recipes.body.devices, (await rig.visit('recipes.localhost', '/')).body], [201, [], 'Recipes: ENOENT']);
        const moved = await rig.call('POST', '/api/v1/services/phone/move', {to: 'vps2'});
        assert.deepStrictEqual([moved.status, moved.body.error], [409, 'phone is given /dev/kvm, and vps2 has no /dev/kvm'], JSON.stringify(moved.body));
        assert.strictEqual((await rig.visit('phone.localhost', '/')).body, 'Pixel 2: virtualized');
    });

});

// The root half of vps1, on a socket as the installed one, whose udevadm gives the device to the
// agent's user
async function root_half(t, dir, kvm)
{
    const root = path.join(dir, 'root');
    const socket_file = path.join(dir, 'root.sock');
    fs.mkdirSync(path.join(root, 'usr', 'bin'), {recursive: true});
    fs.mkdirSync(path.join(root, 'dev'));
    fs.symlinkSync(kvm, path.join(root, 'dev', 'kvm'));
    fs.writeFileSync(path.join(root, 'usr', 'bin', 'udevadm'), `#!/bin/sh\nif [ "$1" = trigger ]; then chmod 600 '${kvm}'; fi\n`, {mode: 0o755});
    const server = net.createServer(function (socket) {
        socket.on('error', () => null);
        socket.once('data', async function (chunk) {
            const {method, params} = JSON.parse(chunk);
            const value = (method === 'device_open') ? await agent_device_open({security_root_dir: root}, USER, params) : {};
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

// What the page of vps1 says of it, drawn from the status as the browser gets it
async function page_said(rig)
{
    const view = (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => v.name === 'vps1');
    const html = await renderToString(createSSRApp((await import(path.join(PUBLIC, 'remote_device.js'))).default, {view, device: '/dev/kvm'}));
    return html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
