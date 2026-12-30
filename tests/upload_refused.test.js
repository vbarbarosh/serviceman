const agent_file_part_finish = require('../src/agent/src/agent_file_part_finish');
const agent_file_part_put = require('../src/agent/src/agent_file_part_put');
const agent_file_part_remove = require('../src/agent/src/agent_file_part_remove');
const agent_file_part_stat = require('../src/agent/src/agent_file_part_stat');
const agent_file_put = require('../src/agent/src/agent_file_put');
const agent_fs_list = require('../src/agent/src/agent_fs_list');
const agent_tar_put = require('../src/agent/src/agent_tar_put');
const assert = require('assert');
const file_manager_serve = require('../modules/file_manager/server/file_manager_serve');
const fs = require('fs');
const http = require('http');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const os = require('os');
const path = require('path');
const test = require('node:test');
const timers = require('timers/promises');

// Four files dropped at once go as one tar, and the disk refuses the whole of it for one of them:
// it was sent again every half a minute, for ever, and the files after that one never went
test('a file the disk will not take fails at once and says why, and the files chosen with it land', async function (t) {
    const {dir, queue} = await uploads_make(t);
    fs.mkdirSync(path.join(dir, 'b.txt'));
    take(queue, dir, ['a.txt', 'b.txt', 'c.txt', 'd.txt']);
    await until(() => queue.copying === false);
    assert.deepStrictEqual(queue.copies.map(v => `${v.name} ${v.phase}`), ['a.txt ok', 'b.txt error', 'c.txt ok', 'd.txt ok']);
    assert.match(queue.copies[1].said, /^EISDIR: illegal operation on a directory, rename /);
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['a.txt', 'b.txt', 'c.txt', 'd.txt'], 'nothing half written is left');
});

// A file over a megabyte goes in parts, and only its last step gives it its name
test('a big file the disk refuses at its end leaves no part of it there', async function (t) {
    const {dir, queue} = await uploads_make(t);
    fs.mkdirSync(path.join(dir, 'film.mp4'));
    queue.take([{file: new File([Buffer.alloc(2*1024*1024)], 'film.mp4'), dir, label: 'film.mp4'}]);
    await until(() => queue.copying === false);
    assert.strictEqual(queue.copies[0].phase, 'error');
    await until(() => fs.readdirSync(dir).length === 1);
});

test('a folder that may not be written fails every file with that reason, and is asked no more', {skip: (process.getuid() === 0) ? 'root writes into every folder' : false}, async function (t) {
    const {dir, queue} = await uploads_make(t);
    fs.chmodSync(dir, 0o555);
    take(queue, dir, ['a.txt', 'b.txt']);
    await until(() => queue.copying === false);
    assert.deepStrictEqual(queue.copies.map(v => [v.phase, v.said.split(',')[0]]), [['error', 'EACCES: permission denied'], ['error', 'EACCES: permission denied']]);
});

test('a file that finds the disk full is sent again, and lands once there is room', async function (t) {
    const {dir, disk, queue} = await uploads_make(t);
    const write = disk.write;
    disk.write = async function () {
        disk.write = write;
        throw new Error('ENOSPC: no space left on device, write');
    };
    take(queue, dir, ['a.txt']);
    await until(() => queue.copies[0].phase === 'retrying');
    assert.strictEqual(queue.copies[0].said, 'ENOSPC: no space left on device, write');
    await until(() => queue.copying === false);
    assert.strictEqual(queue.copies[0].phase, 'ok');
});

// The page's uploads to a folder of this computer, as the agent of a machine writes them, behind
// the File Manager's own doors
async function uploads_make(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-refused-'));
    const disk = {
        list: async v => agent_fs_list({path: v}),
        write: (where, name, source) => bytes_put(source, () => agent_file_put({dir: where, name})),
        write_tar: (where, source) => bytes_put(source, () => agent_tar_put({dir: where})),
        part_stat: (where, name, id) => agent_file_part_stat({dir: where, name, id}),
        part_write: (where, name, id, offset, source) => bytes_put(source, () => agent_file_part_put({dir: where, name, id, offset})),
        part_finish: (where, name, id, size) => agent_file_part_finish({dir: where, name, id, size}),
        part_remove: (where, name, id) => agent_file_part_remove({dir: where, name, id}),
    };
    const server = http.createServer(function (req, res) {
        const tail = new URL(req.url, 'http://test.invalid').pathname.slice('/fs'.length);
        file_manager_serve(req, res, {disk, tail, name: 'laptop', log: ignore});
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    globalThis.addEventListener = ignore;
    globalThis.XMLHttpRequest = request_make;
    const upload_queue = (await import('../modules/file_manager/ui/upload_queue.js')).default;
    const queue = upload_queue(`http://127.0.0.1:${server.address().port}/fs`);
    t.after(async function () {
        queue.stop();
        await until(() => queue.copying === false);
        delete globalThis.XMLHttpRequest;
        await new Promise(v => server.close(v));
        fs.chmodSync(dir, 0o755);
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return {dir, disk, queue};
}

function take(queue, dir, names)
{
    queue.take(names.map(v => ({file: new File([`${v} of the laptop`], v, {lastModified: 1790000000000}), dir, label: v})));
}

// What the agent says of a file or a tar it was sent: one line, or its refusal
async function bytes_put(source, open)
{
    const socket = open();
    return new Promise(function (resolve, reject) {
        socket.on('data', v => resolve(JSON.parse(v)));
        socket.on('error', function (error) {
            socket.destroy();
            reject(error);
        });
        source.on('data', v => socket.write(v, ignore));
        source.on('end', () => socket.end());
    });
}

// The browser's older request, as the page sends a file with it
function request_make()
{
    const heard = {};
    const out = {
        upload: {addEventListener: ignore},
        abort: ignore,
        addEventListener: function (name, listener) {
            heard[name] = listener;
        },
        open: function (method, url) {
            Object.assign(out, {method, url});
        },
        send: async function (body) {
            const answer = await fetch(out.url, {method: out.method, body});
            Object.assign(out, {status: answer.status, responseText: await answer.text()});
            heard.load();
        },
    };
    return out;
}

async function until(ok)
{
    const deadline = Date.now() + 10000;
    while (ok() === false) {
        assert.ok(Date.now() < deadline, `not within 10 seconds: ${ok}`);
        await timers.setTimeout(20);
    }
}
