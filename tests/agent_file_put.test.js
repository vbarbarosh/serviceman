const agent_file_part_finish = require('../src/agent/src/agent_file_part_finish');
const agent_file_part_put = require('../src/agent/src/agent_file_part_put');
const agent_file_part_stat = require('../src/agent/src/agent_file_part_stat');
const agent_file_put = require('../src/agent/src/agent_file_put');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

// A file the host copies here goes to a part file this agent makes; a link somebody planted
// under that name would carry the bytes to wherever it points, so such a name is refused and
// the file it points at stays as it was
test('an upload writes through no link planted at its part name: whole, and in parts', async function () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-put-'));
    try {
        const victim = path.join(dir, 'victim.txt');
        fs.writeFileSync(victim, 'untouched\n');

        // Whole: the part a cut-off copy left is cleared, a link in its place is not written through
        fs.symlinkSync(victim, path.join(dir, '.notes.txt.part'));
        const whole = await written(agent_file_put({dir, name: 'notes.txt', root: dir}), 'the bytes\n');
        assert.strictEqual(whole.error, null);
        assert.strictEqual(fs.readFileSync(path.join(dir, 'notes.txt'), 'utf8'), 'the bytes\n');
        assert.strictEqual(fs.readFileSync(victim, 'utf8'), 'untouched\n');
        assert.strictEqual(fs.existsSync(path.join(dir, '.notes.txt.part')), false);

        // In parts: the parts gather in a file of the agent's own, and a link there is refused
        fs.symlinkSync(victim, path.join(dir, '.big.bin.abcdefgh.part'));
        assert.throws(() => agent_file_part_put({dir, name: 'big.bin', id: 'abcdefgh', offset: 0, root: dir}), /ELOOP|symbolic link/);
        assert.strictEqual(fs.readFileSync(victim, 'utf8'), 'untouched\n');
        fs.unlinkSync(path.join(dir, '.big.bin.abcdefgh.part'));
        const first = await written(agent_file_part_put({dir, name: 'big.bin', id: 'abcdefgh', offset: 0, root: dir}), 'one');
        assert.strictEqual(first.error, null);
        assert.deepStrictEqual(JSON.parse(first.said), {received: 3});
        const second = await written(agent_file_part_put({dir, name: 'big.bin', id: 'abcdefgh', offset: 3, root: dir}), 'two');
        assert.deepStrictEqual(JSON.parse(second.said), {received: 6});
        // The last step too: a link put at the part name after the parts are in is not what is renamed
        fs.unlinkSync(path.join(dir, '.big.bin.abcdefgh.part'));
        fs.symlinkSync(victim, path.join(dir, '.big.bin.abcdefgh.part'));
        await assert.rejects(agent_file_part_finish({dir, name: 'big.bin', id: 'abcdefgh', size: 10, root: dir}), /not the file that was written/);
        assert.strictEqual(fs.existsSync(path.join(dir, 'big.bin')), false);
        assert.strictEqual(fs.readFileSync(victim, 'utf8'), 'untouched\n');
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

// A copy of a big file comes in parts, one of a small file in a tar: both keep the date the file
// had, so a second copy can tell the same file from a newer one
test('a file in parts has the date said with its finish, a new one and one written over; with none said, that of its last part', async function () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-put-'));
    const monday = Date.parse('2026-10-12T09:00:00.500Z');
    async function put(name, id, mtime_ms) {
        await written(agent_file_part_put({dir, name, id, offset: 0, root: dir}), 'film');
        await agent_file_part_finish({dir, name, id, size: 4, mode: 0o644, mtime_ms, root: dir});
        return fs.statSync(path.join(dir, name)).mtimeMs;
    }
    try {
        assert.strictEqual(await put('film.bin', 'abcdefgh', monday), monday);
        assert.strictEqual(await put('film.bin', 'abcdefgi', monday + 60000), monday + 60000);
        fs.symlinkSync(path.join(dir, 'film.bin'), path.join(dir, 'link.bin'));
        assert.strictEqual(await put('link.bin', 'abcdefgj', monday), monday);
        assert.strictEqual(fs.lstatSync(path.join(dir, 'link.bin')).isSymbolicLink(), true);
        for (const said of [undefined, null]) {
            assert.ok(Math.abs(await put('film.bin', 'abcdefgk', said) - Date.now()) < 60000);
        }
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

// What an upload drops is the part this agent made. A folder put under that name while the
// file comes is not its to remove: it stays, and the drop throws nothing at the tunnel
test('an upload dropped after a folder took its part\'s name throws nothing, and the folder stays', async function () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-put-'));
    try {
        const put = agent_file_put({dir, name: 'notes.txt', root: dir});
        put.on('error', function () {});
        await new Promise(v => put.write(Buffer.from('half'), v));
        fs.rmSync(path.join(dir, '.notes.txt.part'));
        fs.mkdirSync(path.join(dir, '.notes.txt.part'));
        fs.writeFileSync(path.join(dir, '.notes.txt.part', 'theirs.txt'), 'kept');
        assert.doesNotThrow(() => put.destroy());
        assert.strictEqual(fs.readFileSync(path.join(dir, '.notes.txt.part', 'theirs.txt'), 'utf8'), 'kept');
        assert.strictEqual(fs.existsSync(path.join(dir, 'notes.txt')), false);
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

// How much of a part is here is asked of the part itself. Through a link under that name the
// answer was the size of the file it points at: whether a file outside the caller's folders is
// there, and how big
test('the size of an upload\'s part is the part\'s own, never that of what a link under its name points at', async function () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-put-'));
    const away = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-away-'));
    try {
        const part = path.join(dir, '.big.bin.abcdefgh.part');
        const asked = {dir, name: 'big.bin', id: 'abcdefgh', root: dir};
        fs.writeFileSync(path.join(away, 'outside.bin'), Buffer.alloc(12345));
        assert.deepStrictEqual(await agent_file_part_stat(asked), {received: 0});
        fs.symlinkSync(path.join(away, 'outside.bin'), part);
        assert.deepStrictEqual(await agent_file_part_stat(asked), {received: 0});
        fs.unlinkSync(part);
        fs.mkdirSync(part);
        assert.deepStrictEqual(await agent_file_part_stat(asked), {received: 0});
        fs.rmdirSync(part);
        fs.writeFileSync(part, 'seven b');
        assert.deepStrictEqual(await agent_file_part_stat(asked), {received: 7});
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
        fs.rmSync(away, {recursive: true, force: true});
    }
});

// The far end of a tunnelled stream written to and ended: what it said back, or its error
function written(stream, text)
{
    return new Promise(function (resolve) {
        let said = '';
        stream.on('data', v => said += v.toString('utf8'));
        stream.on('error', e => resolve({error: e.message, said}));
        stream.on('end', () => resolve({error: null, said}));
        stream.write(Buffer.from(text), function () {
            stream.end();
        });
    });
}
