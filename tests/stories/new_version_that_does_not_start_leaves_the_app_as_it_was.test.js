const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const RUN = `#!/bin/sh\nexec ${process.execPath} list.js\n`;
const LIST_1 = `
const fs = require('fs');
require('http').createServer(function (req, res) {
    if (req.method === 'POST') {
        fs.appendFileSync('data/list.txt', decodeURIComponent(req.url.slice(1)) + '\\n');
    }
    res.end('the list: ' + fs.readFileSync('data/list.txt', 'utf8').trim().split('\\n').join(', '));
}).listen(Number(process.env.PORT), '127.0.0.1');
`;
const LIST_2 = `const draw = require('./draw');\n${LIST_1.replace('\'the list: \' +', 'draw() +')}`;
const DRAW = 'module.exports = () => \'* the list * \';\n';

// See new_version_that_does_not_start_leaves_the_app_as_it_was.md.
describe('New version that does not start leaves the app as it was | stories', function () {

    it('answers as before with every line, says why to the sender, and takes the version put right', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        const machine = rig.machine_start({token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        const folder = path.join(machine.dir, 'services', 'list');
        fs.mkdirSync(path.join(folder, 'bin'), {recursive: true});
        fs.mkdirSync(path.join(folder, 'data'));
        fs.writeFileSync(path.join(folder, 'bin', 'run'), RUN, {mode: 0o755});
        fs.writeFileSync(path.join(folder, 'list.js'), LIST_1);
        fs.writeFileSync(path.join(folder, 'data', 'list.txt'), 'bread\n');
        const added = await rig.call('POST', '/api/v1/services', {service: {name: 'list', type: 'shell', remote: 'vps1', cwd: folder, command: 'bin/run', publish: {host: 'list.localhost', port: await free_port()}}});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        assert.strictEqual((await fetch_host({port: rig.port, host: 'list.localhost', method: 'POST', path: '/milk', token: null})).body, 'the list: bread, milk');

        const sent = await send(rig, {'bin/run': RUN, 'list.js': LIST_2});
        assert.deepStrictEqual([sent.status, sent.body.kept, sent.body.step], [502, 'old', 'start'], JSON.stringify(sent.body));
        assert.match(sent.body.error, /^the new version of list failed, and the version before is back and runs: its program ended \(code 1\) before anything answered/);
        assert.ok(sent.body.said.some(v => /Cannot find module '\.\/draw'/.test(v)), JSON.stringify(sent.body.said));
        assert.strictEqual((await rig.visit('list.localhost', '/')).body, 'the list: bread, milk');

        const again = await send(rig, {'bin/run': RUN, 'list.js': LIST_2, 'draw.js': DRAW});
        assert.strictEqual(again.status, 200, JSON.stringify(again.body));
        assert.strictEqual((await rig.visit('list.localhost', '/')).body, '* the list * bread, milk');
        assert.deepStrictEqual(fs.readdirSync(path.dirname(folder)), ['list'], 'nothing is left beside it');
    });

});

// The files as a zip, sent as `curl -T list.zip` sends them, and the answer read back
async function send(rig, files)
{
    const zip = zip_bytes(Object.keys(files).map(v => ({name: v, bytes: Buffer.from(files[v]), mode: v.startsWith('bin/') ? 0o755 : 0o644})));
    const answer = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/services/list/zip', body: zip});
    return {status: answer.status, body: JSON.parse(answer.body)};
}
