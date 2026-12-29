const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const http = require('http');
const path = require('path');
const story_rig = require('./story_rig');
const util = require('util');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const execFile = util.promisify(child_process.execFile);
const TOKEN_1 = 'perm:first-of-the-tracker';
const TOKEN_2 = 'perm:second-of-the-tracker';

// The page of her issues, or what stands in the way of it
const APP = `#!/usr/bin/env node
const http = require('http');
const {TRACKER_TOKEN, TRACKER_URL} = process.env;
async function page() {
    if ((TRACKER_URL === undefined) || (TRACKER_TOKEN === undefined)) {
        return 'TRACKER_URL and TRACKER_TOKEN are missing';
    }
    const answer = await fetch(TRACKER_URL + '/issues', {headers: {authorization: 'Bearer ' + TRACKER_TOKEN}});
    return (answer.status === 200) ? 'Open: ' + await answer.text() : 'the tracker does not take the token';
}
http.createServer(async (req, res) => res.end(await page())).listen(Number(process.env.PORT), '0.0.0.0');
`;

// See coding_agents_app_has_its_address_and_token_from_its_first_start.md.
describe('Coding agent\'s app has its address and token from its first start | stories', function () {

    it('makes the app with the variables of the call, keeps them through its next version, and takes a new one with no zip', async function (t) {
        const tracker = await tracker_start(t);
        const machine_token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: machine_token}],
            services: [],
        });
        rig.machine_start({token: machine_token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        const {token} = (await rig.call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['app_folders'], apps_own: true})).body;

        // Made with them: the first page that opens has her issues on it
        const made = await zip_sent(rig, token, {TRACKER_URL: tracker.url, TRACKER_TOKEN: TOKEN_1});
        assert.deepStrictEqual([made.status, made.body.env, made.body.address], [201, ['TRACKER_TOKEN', 'TRACKER_URL'], `http://issues.localhost:${rig.port}/`], JSON.stringify(made.body));
        assert.strictEqual((await rig.visit('issues.localhost', '/')).body, 'Open: the gate squeaks, the lamp is out');

        // The next version says nothing of them, and has them
        const next = await zip_sent(rig, token);
        assert.deepStrictEqual([next.status, next.body.env], [200, ['TRACKER_TOKEN', 'TRACKER_URL']], JSON.stringify(next.body));
        assert.strictEqual((await rig.visit('issues.localhost', '/')).body, 'Open: the gate squeaks, the lamp is out');

        // The token runs out, and the new one goes in by itself
        tracker.token = TOKEN_2;
        assert.strictEqual((await rig.visit('issues.localhost', '/')).body, 'the tracker does not take the token');
        const changed = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/apps/issues/env', token, body: JSON.stringify({TRACKER_TOKEN: TOKEN_2})});
        assert.deepStrictEqual([changed.status, JSON.parse(changed.body)], [200, {env: ['TRACKER_TOKEN', 'TRACKER_URL']}]);
        assert.strictEqual((await rig.visit('issues.localhost', '/')).body, 'Open: the gate squeaks, the lamp is out');

        // Told by nobody
        const listed = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', path: '/api/v1/apps', token});
        assert.deepStrictEqual(JSON.parse(listed.body).apps.map(v => v.env), [['TRACKER_TOKEN', 'TRACKER_URL']]);
        const said = {
            answers: JSON.stringify([made, next, changed, listed]),
            log: rig.lines.join('\n'),
            config: fs.readFileSync(rig.config_path, 'utf8'),
            docker: JSON.parse(fs.readFileSync(path.join(rig.dir, 'docker.json'), 'utf8')).commands.join('\n'),
        };
        for (const where of Object.keys(said)) {
            assert.deepStrictEqual([TOKEN_1, TOKEN_2, tracker.url].filter(v => said[where].includes(v)), [], where);
        }
    });

});

// Her tracker: two open issues, for whoever has its token
async function tracker_start(t)
{
    const out = {url: null, token: TOKEN_1};
    const server = http.createServer(function (req, res) {
        res.statusCode = (req.headers.authorization === `Bearer ${out.token}`) ? 200 : 401;
        res.end((res.statusCode === 200) ? 'the gate squeaks, the lamp is out' : '');
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    t.after(() => server.close());
    out.url = `http://127.0.0.1:${server.address().port}`;
    return out;
}

// The line: curl -T issues.zip, and the variables in a header when it is given any
async function zip_sent(rig, token, env)
{
    const file = path.join(rig.dir, 'issues.zip');
    fs.writeFileSync(file, zip_bytes([{name: 'bin/run', bytes: Buffer.from(APP), mode: 0o755}]));
    const header = (env === undefined) ? [] : ['-H', `X-App-Env: ${Buffer.from(JSON.stringify(env)).toString('base64')}`];
    const url = `http://127.0.0.1:${rig.control_port}/api/v1/apps/issues/folder?remote=vps1&image=node:26-alpine`;
    const {stdout} = await execFile('curl', ['--silent', '--write-out', '\n%{http_code}', '-T', file, '-H', `Authorization: Bearer ${token}`].concat(header, url));
    const at = stdout.lastIndexOf('\n');
    return {status: Number(stdout.slice(at + 1)), body: JSON.parse(stdout.slice(0, at))};
}
