const assert = require('assert');
const child_process = require('child_process');
const crypto = require('crypto');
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
const REMOTES = ['vps1', 'desktop'].map(v => ({name: v, token: crypto.randomBytes(16).toString('hex')}));

// The page of his issues, or what stands in the way of it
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

// See app_of_a_coding_agent_opens_on_a_second_remote_with_the_address_and_token_of_the_first.md.
describe('App of a coding agent opens on a second remote with the address and token of the first | stories', function () {

    it('makes the second app with the variables of the first, hands it a new token the same way, and tells nobody a value', async function (t) {
        const tracker = await tracker_start(t);
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: REMOTES,
            services: [],
        });
        for (const {token} of REMOTES) {
            rig.machine_start({token});
        }
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => (v.phase === 'online')), 'both remotes dial in');
        const token = await token_made(rig, 'the coding agent');

        // The first, with what he typed
        const env = Buffer.from(JSON.stringify({TRACKER_URL: tracker.url, TRACKER_TOKEN: TOKEN_1})).toString('base64');
        const first = await zip_sent(rig, token, 'issues', 'vps1', '', ['-H', `X-App-Env: ${env}`]);
        assert.strictEqual(first.status, 201, JSON.stringify(first.body));

        // The second, with nothing typed: its first page has his issues on it
        const second = await zip_sent(rig, token, 'issues-2', 'desktop', '&env_of=issues');
        assert.deepStrictEqual([second.status, second.body.remote, second.body.env, second.body.env_left], [201, 'desktop', ['TRACKER_TOKEN', 'TRACKER_URL'], []], JSON.stringify(second.body));
        assert.strictEqual((await rig.visit('issues-2.localhost', '/')).body, 'Open: the gate squeaks, the lamp is out');

        // The token runs out: he gives the new one to the first app, and the second takes it from there
        tracker.token = TOKEN_2;
        assert.strictEqual((await rig.visit('issues-2.localhost', '/')).body, 'the tracker does not take the token');
        const answers = [
            await env_sent(rig, token, 'issues', {TRACKER_TOKEN: TOKEN_2}),
            await env_sent(rig, token, 'issues-2', {TRACKER_TOKEN: null}),
            await env_sent(rig, token, 'issues-2?of=issues', {}),
        ];
        assert.deepStrictEqual(answers.map(v => v.status), [200, 200, 200], JSON.stringify(answers));
        assert.deepStrictEqual(answers[2].body, {env: ['TRACKER_TOKEN', 'TRACKER_URL'], env_left: []});
        for (const name of ['issues', 'issues-2']) {
            assert.strictEqual((await rig.visit(`${name}.localhost`, '/')).body, 'Open: the gate squeaks, the lamp is out');
        }

        // Another agent of his has no way to them
        const refused = await zip_sent(rig, await token_made(rig, 'another agent'), 'mine', 'desktop', '&env_of=issues');
        assert.deepStrictEqual([refused.status, refused.body.error], [403, 'the token "another agent" may not copy the variables of issues: it has only the apps it made, and it has made none']);

        // Told by nobody
        const said = {
            answers: JSON.stringify([first, second, answers, refused]),
            log: rig.lines.join('\n'),
            config: fs.readFileSync(rig.config_path, 'utf8'),
            docker: JSON.parse(fs.readFileSync(path.join(rig.dir, 'docker.json'), 'utf8')).commands.join('\n'),
        };
        for (const where of Object.keys(said)) {
            assert.deepStrictEqual([TOKEN_1, TOKEN_2, tracker.url].filter(v => said[where].includes(v)), [], where);
        }
    });

});

// His tracker: two open issues, for whoever has its token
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

async function token_made(rig, label)
{
    return (await rig.call('POST', '/api/v1/tokens', {label, remotes: REMOTES.map(v => v.name), rights: ['app_folders'], apps_own: true})).body.token;
}

// The agent's line for a zip: curl -T issues.zip, with the remote and the image in the address
async function zip_sent(rig, token, name, remote, more, args = [])
{
    const file = path.join(rig.dir, 'issues.zip');
    fs.writeFileSync(file, zip_bytes([{name: 'bin/run', bytes: Buffer.from(APP), mode: 0o755}]));
    return await line_sent(rig, token, `/api/v1/apps/${name}/folder?remote=${remote}&image=node:26-alpine${more}`, ['-T', file].concat(args));
}

// Its line for the variables alone: curl -X PUT -d '{}' …/env?of=issues
async function env_sent(rig, token, asked, env)
{
    const [name, query] = asked.split('?');
    return await line_sent(rig, token, `/api/v1/apps/${name}/env${(query === undefined) ? '' : `?${query}`}`, ['-X', 'PUT', '-d', JSON.stringify(env)]);
}

async function line_sent(rig, token, address, args)
{
    const {stdout} = await execFile('curl', ['--silent', '--write-out', '\n%{http_code}', '-H', `Authorization: Bearer ${token}`].concat(args, [`http://127.0.0.1:${rig.control_port}${address}`]));
    const at = stdout.lastIndexOf('\n');
    return {status: Number(stdout.slice(at + 1)), body: JSON.parse(stdout.slice(0, at))};
}
