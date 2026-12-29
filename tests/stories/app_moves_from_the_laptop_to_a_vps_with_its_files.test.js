const assert = require('assert');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const test = require('node:test');

const TOKENS = {laptop: 'a'.repeat(32), vps1: 'b'.repeat(32)};

// Its first line says which machine answers, its agent's folder being in its environment; then the
// notes it keeps, one of which it writes at every visit but serviceman's own look whether it is up
const SERVER = `
const fs = require('fs');
const file = __dirname + '/data/notes.txt';
require('http').createServer(function (req, res) {
    if (req.url !== '/') {
        fs.appendFileSync(file, req.url + '\\n');
    }
    res.end(process.env.SERVICEMAN_AGENT_DIR + '\\n' + (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''));
}).listen(Number(process.env.PORT), '127.0.0.1');
`;

test('an app moves from the laptop to a VPS with its files, and what it had on the laptop stays until it is deleted there', async function (t) {
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    });
    const laptop = rig.machine_start({token: TOKENS.laptop});
    const vps1 = rig.machine_start({token: TOKENS.vps1});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both machines dial in');

    // Her notes on the laptop, as New service makes an app folder: in its agent's folder, with a key
    // only she may read, and set up once by bin/configure
    const folder = path.join(laptop.dir, 'services', 'notes');
    fs.mkdirSync(path.join(folder, 'bin'), {recursive: true});
    fs.mkdirSync(path.join(folder, 'data'), {mode: 0o700});
    fs.writeFileSync(path.join(folder, 'bin', 'run'), `#!/bin/sh\nexec ${process.execPath} server.js\n`, {mode: 0o755});
    fs.writeFileSync(path.join(folder, 'bin', 'configure'), '#!/bin/sh\necho "$SERVICEMAN_AGENT_DIR" >> data/configured\n', {mode: 0o755});
    fs.writeFileSync(path.join(folder, 'server.js'), SERVER);
    fs.writeFileSync(path.join(folder, 'data', 'settings.json'), '{"key": "hers"}', {mode: 0o600});
    const port = await free_port();
    const service = {name: 'notes', type: 'shell', remote: 'laptop', cwd: folder, command: 'bin/run', publish: {host: 'notes.localhost', port}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
    assert.strictEqual((await rig.visit('notes.localhost', '/monday')).body, `${laptop.dir}\n/monday\n`);

    // What the page shows before the button: where it goes, how much, and that nothing is in the way
    const plan = (await rig.call('GET', '/api/v1/services/notes/move?to=vps1')).body;
    const there = path.join(vps1.dir, 'services', 'notes');
    assert.deepStrictEqual([plan.stops, plan.folder.from, plan.folder.to], [[], folder, there]);
    assert.deepStrictEqual(plan.things.map(v => [v.kind, v.path, v.to, v.bring]), [['folder', folder, there, true]]);
    assert.ok(plan.bytes > 0);

    const begun = await rig.call('POST', '/api/v1/services/notes/move', {to: 'vps1'});
    assert.strictEqual(begun.status, 200, JSON.stringify(begun.body));
    assert.deepStrictEqual([begun.body.going.from, begun.body.going.to], ['laptop', 'vps1']);
    await rig.until(async () => (await notes_of(rig)).move.ended !== null, 'the move ends');
    const moved = await notes_of(rig);
    assert.deepStrictEqual([moved.move.ended.ok, moved.move.ended.reason, moved.phase, moved.instances[0].remote], [true, '', 'running', 'vps1'], rig.lines.slice(-30).join('\n'));

    // Her visitors find it at the same address, with all it had
    assert.strictEqual((await rig.visit('notes.localhost', '/tuesday')).body, `${vps1.dir}\n/monday\n/tuesday\n`);
    assert.strictEqual(fs.statSync(path.join(there, 'data')).mode & 0o777, 0o700);
    assert.strictEqual(fs.statSync(path.join(there, 'data', 'settings.json')).mode & 0o777, 0o600);
    assert.strictEqual(fs.readFileSync(path.join(there, 'data', 'configured'), 'utf8'), `${vps1.dir}\n`, 'set up for the machine it runs on');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services, [Object.assign({}, service, {remote: 'vps1', cwd: there})]);

    // The laptop has it still, as it was when it left, until she presses Delete it on laptop
    assert.strictEqual(fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8'), '/monday\n');
    assert.deepStrictEqual(moved.move.left.map(v => [v.machine, v.paths]), [['laptop', [folder]]]);
    const deleted = await rig.call('POST', '/api/v1/services/notes/move/left', {machine: 'laptop', delete: true});
    assert.deepStrictEqual([deleted.status, deleted.body.left], [200, []], JSON.stringify(deleted.body));
    assert.strictEqual(fs.existsSync(folder), false);
    assert.strictEqual((await rig.visit('notes.localhost', '/wednesday')).body, `${vps1.dir}\n/monday\n/tuesday\n/wednesday\n`);
});

async function notes_of(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'notes');
}
