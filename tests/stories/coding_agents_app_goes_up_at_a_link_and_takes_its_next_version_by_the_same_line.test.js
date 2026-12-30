const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const util = require('util');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const execFile = util.promisify(child_process.execFile);

// The plants, and how often they were watered: kept in data/, which the app makes itself
function app_of(title)
{
    return `#!/usr/bin/env node
const fs = require('fs');
const http = require('http');
fs.mkdirSync('data', {recursive: true});
http.createServer(function (req, res) {
    if (req.url === '/water') {
        fs.appendFileSync('data/watered.txt', 'the fern\\n');
    }
    res.end(${JSON.stringify(`${title}: `)} + (fs.existsSync('data/watered.txt') ? fs.readFileSync('data/watered.txt', 'utf8') : 'nothing watered yet'));
}).listen(Number(process.env.PORT), '0.0.0.0');
`;
}

// See coding_agents_app_goes_up_at_a_link_and_takes_its_next_version_by_the_same_line.md.
describe('Coding agent\'s app goes up at a link and takes its next version by the same line | stories', function () {

    it('makes the app of the zip, says what broke in the program\'s own words, and keeps its data through the next version', async function (t) {
        const machine_token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: machine_token}],
            services: [],
        });
        const machine = rig.machine_start({token: machine_token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        assert.strictEqual((await zip_sent(rig, fetch_host.OWNER_TOKEN, 'diary', app_of('Rita\'s diary'))).status, 201, 'an app of her own');
        const made = await rig.call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['apps', 'app_folders'], apps_own: true});
        const {token} = made.body;

        // The first try: a word misspelt
        const broken = await zip_sent(rig, token, 'plants', app_of('Plants').replace('http.createServer', 'http.creatServer'));
        assert.deepStrictEqual([broken.status, broken.body.step], [502, 'start'], JSON.stringify(broken.body));
        assert.match(broken.body.said.join('\n'), /TypeError: http\.creatServer is not a function/);
        const folder = path.join(machine.dir, 'services', 'plants');
        assert.strictEqual(fs.existsSync(folder), false, 'nothing of it is left on the VPS');
        assert.deepStrictEqual(names_kept(rig), ['diary'], 'nor in serviceman');

        // Mended, by the same line: its link opens it
        const up = await zip_sent(rig, token, 'plants', app_of('Plants'));
        assert.deepStrictEqual([up.status, up.body.made, up.body.address], [201, true, `http://plants.localhost:${rig.port}/`], JSON.stringify(up.body));
        assert.strictEqual((await rig.visit('plants.localhost', '/')).body, 'Plants: nothing watered yet');
        await rig.visit('plants.localhost', '/water');

        // The next day, the next version: the same line, the same link, and the fern was watered
        const next = await zip_sent(rig, token, 'plants', app_of('Plants to water'));
        assert.deepStrictEqual([next.status, next.body.made, next.body.address], [200, false, up.body.address], JSON.stringify(next.body));
        assert.strictEqual((await rig.visit('plants.localhost', '/')).body, 'Plants to water: the fern\n');

        // It sees its own app and how it stands, and Rita's is not its to touch
        const listed = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', path: '/api/v1/apps', token});
        assert.deepStrictEqual(JSON.parse(listed.body).apps.map(v => [v.name, v.kind, v.remote, v.phase]), [['plants', 'folder', 'vps1', 'running']]);
        const hers = await zip_sent(rig, token, 'diary', app_of('Not a diary'));
        assert.deepStrictEqual([hers.status, hers.body.error], [403, 'the token "the coding agent" may not send a new version of diary: it sends only the apps it made, plants']);
        assert.strictEqual((await rig.visit('diary.localhost', '/')).body, 'Rita\'s diary: nothing watered yet');
    });

});

// The agent's line: curl -T <name>.zip, with the machine and the image in the address
async function zip_sent(rig, token, name, program)
{
    const file = path.join(rig.dir, `${name}.zip`);
    fs.writeFileSync(file, zip_bytes([{name: 'bin/run', bytes: Buffer.from(program), mode: 0o755}]));
    const url = `http://127.0.0.1:${rig.control_port}/api/v1/apps/${name}/folder?remote=vps1&image=node:26-alpine`;
    const {stdout} = await execFile('curl', ['--silent', '--write-out', '\n%{http_code}', '-T', file, '-H', `Authorization: Bearer ${token}`, url]);
    const at = stdout.lastIndexOf('\n');
    return {status: Number(stdout.slice(at + 1)), body: JSON.parse(stdout.slice(0, at))};
}

function names_kept(rig)
{
    return JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services.map(v => v.name);
}
