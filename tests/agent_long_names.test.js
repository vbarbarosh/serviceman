const agent_file_part_finish = require('../src/agent/src/agent_file_part_finish');
const agent_file_part_put = require('../src/agent/src/agent_file_part_put');
const agent_file_part_stat = require('../src/agent/src/agent_file_part_stat');
const agent_file_put = require('../src/agent/src/agent_file_put');
const agent_tar_put = require('../src/agent/src/agent_tar_put');
const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

// A disk takes a name of 255 bytes, 127 Cyrillic letters. Two that begin alike, as the parts of one film do
const FIRST = `${'я'.repeat(125)}1.txt`;
const SECOND = `${'я'.repeat(125)}2.txt`;

// Until its last byte is in, a file has a name of its own beside the real one, which was the real
// one with some letters more: past 249 bytes no disk took it, and the copy was tried for ever
test('a file whose name is as long as a disk takes lands, sent whole, in parts or in a tar', async function (t) {
    assert.strictEqual(Buffer.byteLength(FIRST), 255);
    const dir = dir_make(t);
    for (const [name, text] of [[FIRST, 'one'], [SECOND, 'two']]) {
        await sent(agent_file_put({dir, name}), Buffer.from(text));
    }
    assert.deepStrictEqual(files_of(dir), {[FIRST]: 'one', [SECOND]: 'two'}, 'whole');

    const parts = dir_make(t);
    for (const [name, text] of [[FIRST, 'one'], [SECOND, 'two']]) {
        await sent(agent_file_part_put({dir: parts, name, id: 'abcdefgh', offset: 0}), Buffer.from(text));
    }
    assert.strictEqual((await agent_file_part_stat({dir: parts, name: FIRST, id: 'abcdefgh'})).received, 3, 'found again after a cut');
    for (const name of [FIRST, SECOND]) {
        await agent_file_part_finish({dir: parts, name, id: 'abcdefgh', size: 3});
    }
    assert.deepStrictEqual(files_of(parts), {[FIRST]: 'one', [SECOND]: 'two'}, 'in parts');

    const tarred = child_process.execFileSync('tar', ['-C', dir, '-cf', '-', FIRST, SECOND]);
    const unpacked = dir_make(t);
    await sent(agent_tar_put({dir: unpacked}), tarred);
    assert.deepStrictEqual(files_of(unpacked), {[FIRST]: 'one', [SECOND]: 'two'}, 'in a tar');
});

// Every file of a folder, a part left behind too, with what is in it
function files_of(dir)
{
    return Object.fromEntries(fs.readdirSync(dir).sort().map(v => [v, fs.readFileSync(path.join(dir, v), 'utf8')]));
}

function sent(socket, bytes)
{
    return new Promise(function (resolve, reject) {
        socket.on('data', function () {});
        socket.on('end', resolve);
        socket.on('error', reject);
        socket.write(bytes, function () {});
        socket.end();
    });
}

function dir_make(t)
{
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-long-names-'));
    t.after(() => fs.rmSync(out, {recursive: true, force: true}));
    return out;
}
