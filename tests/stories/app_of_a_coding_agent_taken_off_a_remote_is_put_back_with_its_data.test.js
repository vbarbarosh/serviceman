const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const util = require('util');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const execFile = util.promisify(child_process.execFile);

// What grows, a line each: kept in data/, which the app makes itself
const APP = `#!/usr/bin/env node
const fs = require('fs');
const http = require('http');
fs.mkdirSync('data', {recursive: true});
http.createServer(function (req, res) {
    if (req.url === '/beans') {
        fs.appendFileSync('data/garden.txt', 'beans\\n');
    }
    res.end('Growing: ' + (fs.existsSync('data/garden.txt') ? fs.readFileSync('data/garden.txt', 'utf8') : 'nothing'));
}).listen(Number(process.env.PORT), '0.0.0.0');
`;

// See app_of_a_coding_agent_taken_off_a_remote_is_put_back_with_its_data.md.
describe('App of a coding agent taken off a remote is put back with its data | stories', function () {

    it('goes in the folder it left, after a version that fails as well, and nobody else gets that folder', async function (t) {
        const remote_token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: remote_token}],
            services: [],
        });
        rig.machine_start({token: remote_token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        const [token, other] = [await token_made(rig, 'the coding agent'), await token_made(rig, 'another agent')];
        assert.strictEqual((await zip_sent(rig, token, APP)).status, 201);
        assert.strictEqual((await rig.visit('garden.localhost', '/beans')).body, 'Growing: beans\n');

        // November: off the list, and its link opens nothing
        assert.strictEqual((await line_sent(rig, token, '/api/v1/apps/garden', ['-X', 'DELETE'])).status, 200);
        assert.strictEqual((await rig.visit('garden.localhost', '/')).status, 404);

        // Somebody else's agent is not given what she wrote
        const refused = await zip_sent(rig, other, APP);
        assert.deepStrictEqual([refused.status, /^Folder in use: /.test(refused.body.error)], [409, true], JSON.stringify(refused.body));

        // March: one that does not start first, then the app
        const failed = await zip_sent(rig, token, '#!/bin/sh\necho no seeds\nexit 3\n');
        assert.deepStrictEqual([failed.status, failed.body.step, failed.body.said], [502, 'start', ['no seeds']], JSON.stringify(failed.body));
        const back = await zip_sent(rig, token, APP);
        assert.deepStrictEqual([back.status, back.body.made, back.body.back, back.body.address], [201, true, true, `http://garden.localhost:${rig.port}/`], JSON.stringify(back.body));
        assert.strictEqual((await rig.visit('garden.localhost', '/beans')).body, 'Growing: beans\nbeans\n');
    });

});

async function token_made(rig, label)
{
    return (await rig.call('POST', '/api/v1/tokens', {label, remotes: ['vps1'], rights: ['apps', 'app_folders'], apps_own: true})).body.token;
}

// The agent's line for a zip: curl -T garden.zip, with the remote and the image in the address
async function zip_sent(rig, token, program)
{
    const file = path.join(rig.dir, 'garden.zip');
    fs.writeFileSync(file, zip_bytes([{name: 'bin/run', bytes: Buffer.from(program), mode: 0o755}]));
    return await line_sent(rig, token, '/api/v1/apps/garden/folder?remote=vps1&image=node:26-alpine', ['-T', file]);
}

async function line_sent(rig, token, address, args)
{
    const {stdout} = await execFile('curl', ['--silent', '--write-out', '\n%{http_code}', '-H', `Authorization: Bearer ${token}`].concat(args, [`http://127.0.0.1:${rig.control_port}${address}`]));
    const at = stdout.lastIndexOf('\n');
    return {status: Number(stdout.slice(at + 1)), body: JSON.parse(stdout.slice(0, at))};
}
