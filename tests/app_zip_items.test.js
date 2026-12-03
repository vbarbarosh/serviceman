const app_zip_items = require('../src/main/src/helpers/app_zip_items');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');

const RUN = Buffer.from('#!/bin/sh\nexec node server.js\n');
const SCRIPT = Buffer.from('#!/bin/sh\n');

test('a zip of an app folder is read as the page reads one: its one top folder stripped, data/ left out and counted, modes kept or guessed', async function () {
    const zip = zip_bytes([
        {name: 'lab/', bytes: null},
        {name: 'lab/bin/', bytes: null},
        {name: 'lab/bin/run', bytes: RUN, mode: 0o755},
        {name: 'lab/server.js', bytes: Buffer.from('x'), mode: 0},
        {name: 'lab/tools/go.sh', bytes: SCRIPT, mode: 0},
        {name: 'lab/bin/build', bytes: SCRIPT, mode: 0},
        {name: 'lab/data/', bytes: null},
        {name: 'lab/data/kept.txt', bytes: Buffer.from('mine')},
    ]);
    const read = await app_zip_items('lab.zip', zip, ['bin/run']);
    assert.deepStrictEqual(read.items.map(v => [v.path, v.dir ? 'dir' : v.mode.toString(8)]), [['bin/', 'dir'], ['bin/run', '755'], ['server.js', '644'], ['tools/go.sh', '755'], ['bin/build', '755']]);
    assert.deepStrictEqual([read.files, read.bytes, read.data_files, read.configure, read.build], [4, RUN.length + 1 + SCRIPT.length*2, 1, false, true]);
    assert.strictEqual((await bytes_of(read.items[1])).equals(RUN), true);
    assert.strictEqual(read.items[1].mtime_s > 0, true, 'the time the zip keeps');
});

// A zip made where the run bits were lost says 644 of its bin/run: what serviceman runs itself
// runs whatever the zip says, and every other file keeps the mode it came with
test('bin/run, bin/configure and bin/build run whatever mode the zip gives them; the rest keep theirs', async function () {
    const zip = zip_bytes([
        {name: 'bin/run', bytes: RUN, mode: 0o644},
        {name: 'bin/configure', bytes: SCRIPT, mode: 0o600},
        {name: 'bin/build', bytes: SCRIPT, mode: 0o644},
        {name: 'bin/notes.txt', bytes: Buffer.from('x'), mode: 0o644},
        {name: 'server.js', bytes: Buffer.from('x'), mode: 0o640},
    ]);
    const read = await app_zip_items('lab.zip', zip, ['bin/run']);
    assert.deepStrictEqual(read.items.map(v => [v.path, v.mode.toString(8)]), [['bin/run', '755'], ['bin/configure', '711'], ['bin/build', '755'], ['bin/notes.txt', '644'], ['server.js', '640']]);
});

test('bin/run at the top is the app as it is, whatever is beside it; a zip with no data/ says so', async function () {
    const read = await app_zip_items('lab.zip', zip_bytes([{name: 'bin/run', bytes: RUN}, {name: 'notes/', bytes: null}, {name: 'notes/x.txt', bytes: Buffer.from('x')}]), ['bin/run']);
    assert.deepStrictEqual(read.items.map(v => v.path), ['bin/run', 'notes/', 'notes/x.txt']);
    assert.deepStrictEqual([read.files, read.data_files], [2, null]);
});

test('a docker service kept as a folder starts with its compose file, and bin/run is not asked of it', async function () {
    const compose = Buffer.from('services:\n  web:\n    image: demo/shop\n');
    const read = await app_zip_items('shop.zip', zip_bytes([{name: 'shop/compose.yaml', bytes: compose}, {name: 'shop/env', bytes: Buffer.from('A=1\n')}, {name: 'shop/data/kept.txt', bytes: Buffer.from('mine')}]), app_zip_items.COMPOSE_FILES);
    assert.deepStrictEqual(read.items.map(v => v.path), ['compose.yaml', 'env']);
    assert.strictEqual(read.data_files, 1);
    const named = await app_zip_items('echo.zip', zip_bytes([{name: 'docker-compose.yml', bytes: compose}]), app_zip_items.COMPOSE_FILES);
    assert.deepStrictEqual(named.items.map(v => v.path), ['docker-compose.yml'], 'any name compose looks for');
    await assert.rejects(app_zip_items('shop.zip', zip_bytes([{name: 'bin/run', bytes: RUN}]), app_zip_items.COMPOSE_FILES), /^Error: shop\.zip has no compose\.yaml, compose\.yml, docker-compose\.yaml or docker-compose\.yml, at its top or in its one folder/);
});

// What the page says of a folder or a zip it will not send, said here with the zip's name, and
// before anything of it is sent: the name walks out, the list lies about a size, the zip is
// not one
test('a zip that is no app, or one made to do harm, is refused with a sentence', async function () {
    const cases = [
        [[], /^Error: lab\.zip is empty\.$/],
        [[{name: 'a/', bytes: null}, {name: 'b/', bytes: null}, {name: 'a/bin/run', bytes: RUN}], /^Error: lab\.zip has no bin\/run, at its top or in its one folder/],
        [[{name: 'lab/bin/run', bytes: RUN}, {name: 'lab/current', bytes: Buffer.from('v1'), link: true}], /^Error: lab\.zip holds links, which are not sent/],
        [[{name: 'lab/bin/run', bytes: RUN}, {name: 'lab/../escape.sh', bytes: RUN}], /^Error: lab\.zip names lab\/\.\.\/escape\.sh, which leads outside the folder\.$/],
        [[{name: 'bin/run', bytes: RUN}, {name: '/etc/passwd', bytes: RUN}], /names \/etc\/passwd, which leads outside the folder/],
        [[{name: 'lab/bin/run', bytes: RUN, size: 2}], /^Error: lab\.zip: lab\/bin\/run does not unpack as the zip says/],
        [[{name: 'lab/bin/run', bytes: RUN}].concat(Array.from({length: 17}, (v, i) => ({name: `lab/${i}.bin`, bytes: RUN, size: 0xfffffff0}))), /^Error: lab\.zip: its files come to more than \d+ bytes unpacked/],
        [[{name: 'lab/bin/run', bytes: RUN, size: 0x7fffffff}], /^Error: lab\.zip: lab\/bin\/run does not unpack as the zip says: it is \d+ bytes, its list says 2147483647$/],
    ];
    for (const [files, re] of cases) {
        await assert.rejects(app_zip_items('lab.zip', zip_bytes(files), ['bin/run']), re, JSON.stringify(files.map(v => v.name)));
    }
    await assert.rejects(app_zip_items('lab.zip', Buffer.from('not a zip at all'), ['bin/run']), /^Error: lab\.zip: it is not a zip: it has no list of its files at its end$/);
    await assert.rejects(app_zip_items('lab.zip', Buffer.alloc(0), ['bin/run']), /^Error: lab\.zip: it is empty, not a zip$/);
});

// A zip above 4 GiB, or of more than 65535 files, keeps its sizes and places in zip64 fields:
// read as any other, from a Buffer or from a file on disk
test('a zip64 is read as a plain zip is, from a file as from a Buffer', async function () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip64-'));
    try {
        const files = [{name: 'lab/bin/run', bytes: RUN}, {name: 'lab/big.txt', bytes: Buffer.from('x'.repeat(100000))}];
        const file = path.join(dir, 'lab.zip');
        fs.writeFileSync(file, zip_bytes(files, {zip64: true}));
        for (const source of [zip_bytes(files, {zip64: true}), file]) {
            const read = await app_zip_items('lab.zip', source, ['bin/run']);
            assert.deepStrictEqual(read.items.map(v => [v.path, v.size]), [['bin/run', RUN.length], ['big.txt', 100000]]);
            assert.strictEqual((await bytes_of(read.items[1])).toString(), 'x'.repeat(100000));
        }
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

async function bytes_of(item)
{
    const chunks = [];
    for await (const chunk of item.stream()) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}
