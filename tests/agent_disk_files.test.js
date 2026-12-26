const agent_disk_files = require('../src/agent/src/agent_disk_files');
const agent_disk_usage = require('../src/agent/src/agent_disk_usage');
const agent_root_socket = require('../src/agent/src/agent_root_socket');
const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const test = require('node:test');

const MB = 1024*1024;

// A folder of its own for one test, {name: size} in it, each path made
function folder_made(t, files)
{
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-files-'));
    t.after(function () {
        // What a test had locked opens again, to be removed
        child_process.execFileSync('chmod', ['-R', 'u+rwX', out]);
        fs.rmSync(out, {recursive: true, force: true});
    });
    for (const [name, size] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(out, name)), {recursive: true});
        fs.writeFileSync(path.join(out, name), Buffer.alloc(size, 1));
    }
    return out;
}

// The tree ended at "files here 2.5GB": which file it was, it did not say
test('the biggest files of a folder are named, biggest first, and the small ones are one number', async function (t) {
    const files = {'talk.mkv': 6*MB, 'old/big.log': 3*MB, 'notes.db': 2*MB};
    for (let i = 0; i < 30; ++i) {
        files[`page-${i}.txt`] = 4096;
    }
    const dir = folder_made(t, files);
    fs.symlinkSync('talk.mkv', path.join(dir, 'latest.mkv'));
    const answer = await agent_disk_usage({path: dir}, {docker: 'docker'});
    assert.deepStrictEqual(answer.files_named, [{name: 'talk.mkv', size: 6*MB, links: 1}, {name: 'notes.db', size: 2*MB, links: 1}]);
    assert.deepStrictEqual(answer.files_rest, {count: 30, size: 30*4096}, 'a link to a file is not one more file');
    assert.strictEqual(answer.files_gone, 0);
    assert.deepStrictEqual(answer.folders.map(v => path.basename(v.path)), ['old']);
});

// No one photo of ten thousand is what fills the disk
test('where no file stands out, none is named', async function (t) {
    const files = {};
    for (let i = 0; i < 200; ++i) {
        files[`photo-${i}.jpg`] = 8192;
    }
    const answer = await agent_disk_usage({path: folder_made(t, files)}, {docker: 'docker'});
    assert.deepStrictEqual([answer.files_named, answer.files_rest], [[], {count: 200, size: 200*8192}]);
    const empty = await agent_disk_usage({path: folder_made(t, {})}, {docker: 'docker'});
    assert.deepStrictEqual([empty.files_named, empty.files_rest, empty.files_gone], [[], {count: 0, size: 0}, 0]);
});

// The count is kept for an hour, and the names are read as the folder is opened: a file deleted
// in between is said to be gone, or the folder's size would have nothing under it
test('what was counted and is there no more is said', async function (t) {
    const dir = folder_made(t, {'big/a.mkv': 20*MB, 'big/b.mkv': 10*MB});
    await agent_disk_usage({path: dir, kept: true}, {docker: 'docker'});
    fs.rmSync(path.join(dir, 'big/a.mkv'));
    const opened = await agent_disk_usage({path: path.join(dir, 'big'), kept: true}, {docker: 'docker'});
    assert.ok(opened.total >= 30*MB, 'the count is the one from before');
    assert.deepStrictEqual(opened.files_named.map(v => v.name), ['b.mkv']);
    assert.strictEqual(opened.files_gone, 20*MB);
    assert.strictEqual(opened.gone, false);
    const again = await agent_disk_usage({path: path.join(dir, 'big')}, {docker: 'docker'});
    assert.deepStrictEqual([again.files_gone, again.files_named.map(v => v.name)], [0, ['b.mkv']]);

    // The whole folder gone: the count still has it, and says so
    fs.rmSync(path.join(dir, 'big'), {recursive: true});
    const missing = await agent_disk_usage({path: path.join(dir, 'big'), kept: true}, {docker: 'docker'});
    assert.deepStrictEqual([missing.gone, missing.files_named, missing.locked], [true, null, []]);
});

// A backup made of hard links: du counts the file once, under the first of its names it meets
test('a file of several names says how many, and is one file in what is gone', async function (t) {
    const dir = folder_made(t, {'disk.img': 20*MB});
    fs.linkSync(path.join(dir, 'disk.img'), path.join(dir, 'disk.img.1'));
    const answer = await agent_disk_usage({path: dir}, {docker: 'docker'});
    assert.deepStrictEqual(answer.files_named.map(v => [v.name, v.links]).sort(), [['disk.img', 2], ['disk.img.1', 2]]);
    fs.writeFileSync(path.join(dir, 'other.img'), Buffer.alloc(4*MB, 1));
    await agent_disk_usage({path: dir}, {docker: 'docker'});
    fs.rmSync(path.join(dir, 'other.img'));
    const opened = await agent_disk_usage({path: dir, kept: true}, {docker: 'docker'});
    assert.strictEqual(opened.files_gone, 4*MB);
});

// Docker's logs lie in folders only root may open, and are the classic file that fills a disk
test('a folder of root\'s has its files named by the root half, and says that Files cannot open it', {skip: (process.getuid() === 0) ? 'root reads every folder' : false}, async function (t) {
    const dir = folder_made(t, {'docker/web/web-json.log': 20*MB});
    const locked = path.join(dir, 'docker/web');
    const socket = path.join(folder_made(t, {}), 'root.sock');
    const asked = [];
    const rig = {is_old: false};

    // The root half's side of the socket; what only root may read opens for the time of the job
    const server = net.createServer(function (conn) {
        conn.on('data', async function (chunk) {
            const job = JSON.parse(chunk.toString('utf8'));
            if (job.method === 'ping') {
                conn.end(`${JSON.stringify({type: 'reply', ok: true, value: {at: Date.now()}})}\n`);
                return;
            }
            asked.push(job.method);
            if ((job.method === 'disk_files') && (rig.is_old === true)) {
                conn.end(`${JSON.stringify({type: 'reply', ok: false, error: 'the root agent knows nothing called disk_files'})}\n`);
                return;
            }
            fs.chmodSync(locked, 0o755);
            const value = (job.method === 'disk_files') ? await agent_disk_files.read(job.params) : await agent_disk_usage.root(job.params, function (stream, text) {
                conn.write(`${JSON.stringify({type: 'line', stream, text})}\n`);
            });
            fs.chmodSync(locked, 0o000);
            conn.end(`${JSON.stringify({type: 'reply', ok: true, value})}\n`);
        });
    });
    await new Promise(v => server.listen(socket, v));
    t.after(function () {
        server.close();
    });
    fs.chmodSync(locked, 0o000);

    const options = {docker: 'docker', root_socket: socket};
    assert.strictEqual(agent_root_socket(options), socket);
    const above = await agent_disk_usage({path: path.join(dir, 'docker'), kept: true}, options);
    assert.strictEqual(above.rooted, true);
    assert.deepStrictEqual(above.locked, [locked]);
    const opened = await agent_disk_usage({path: locked, kept: true}, options);
    assert.deepStrictEqual(opened.files_named, [{name: 'web-json.log', size: 20*MB, links: 1}]);
    assert.deepStrictEqual(opened.locked, [locked]);
    assert.deepStrictEqual(asked, ['disk_usage', 'disk_files'], 'its own folders are read by the agent itself');

    // A root half from before: the names are not known, and the size is said as it was
    rig.is_old = true;
    const old = await agent_disk_usage({path: locked, kept: true}, options);
    assert.deepStrictEqual([old.files_named, old.files_rest, old.files_gone], [null, null, 0]);
    assert.ok(old.files >= 20*MB);
});
