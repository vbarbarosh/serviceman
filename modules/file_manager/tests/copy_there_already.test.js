const assert = require('assert');
const file_manager_transfers_serve = require('../server/file_manager_transfers_serve');
const http = require('http');
const path = require('path');
const stream = require('stream');
const tar_parser = require('../server/tar_parser');
const test = require('node:test');
const transfer_queue = require('../server/transfer_queue');

// Two dates a file may have: written on Monday, and again on Friday
const MONDAY = Date.parse('2026-10-12T09:00:00Z');
const FRIDAY = Date.parse('2026-10-16T14:30:00Z');

// A report mended on the server was written over by the older one of the laptop, and nothing said
// that one was there
test('what of a copy is there already is asked before it goes: a file by itself', async function (t) {
    const {there} = await copies_run(t, {
        laptop: {'/home/user/report.txt': ['as of Monday', MONDAY], '/home/user/new.txt': ['new', MONDAY]},
        server: {'/srv/docs/report.txt': ['as of Friday, mended', FRIDAY]},
    });
    assert.deepStrictEqual(await there('/home/user/report.txt', '/srv/docs'), {
        files: 1,
        there: 1,
        newer: 1,
        same: 0,
        taken: ['report.txt'],
        names: [{path: 'report.txt', kind: 'file', size: 20, mtime_ms: FRIDAY, from: {size: 12, mtime_ms: MONDAY}, standing: 'newer'}],
    });
    assert.deepStrictEqual(await there('/home/user/new.txt', '/srv/docs'), {files: 1, there: 0, newer: 0, same: 0, taken: [], names: []});
    assert.deepStrictEqual(await there('/home/user/new.txt', '/srv/not/made/yet'), {files: 1, there: 0, newer: 0, same: 0, taken: [], names: []});
});

test('of a folder, the files both have, the newer ones there first', async function (t) {
    const {there} = await copies_run(t, {
        laptop: {
            '/home/user/kit/a.txt': ['same', MONDAY],
            '/home/user/kit/deep/b.txt': ['older here', MONDAY],
            '/home/user/kit/deep/c.txt': ['newer here', FRIDAY],
            '/home/user/kit/only-here.txt': ['x', MONDAY],
        },
        server: {
            '/srv/kit/a.txt': ['same', MONDAY],
            '/srv/kit/deep/b.txt': ['newer there', FRIDAY],
            '/srv/kit/deep/c.txt': ['old', MONDAY],
            '/srv/kit/only-there.txt': ['y', FRIDAY],
        },
    });
    const said = await there('/home/user/kit', '/srv');
    assert.deepStrictEqual([said.files, said.there, said.newer, said.same], [4, 3, 1, 1]);
    assert.deepStrictEqual(said.names.map(v => v.path), ['kit/deep/b.txt', 'kit/deep/c.txt', 'kit/a.txt'], 'newer there, then another file, then the same by size and date');

    const fresh = await there('/home/user/kit', '/srv/elsewhere');
    assert.deepStrictEqual([fresh.files, fresh.there, fresh.names], [null, 0, []], 'nothing there to compare with: the folder is not walked for the answer');
});

test('several names of a folder are asked about at once; one that is not there leaves the count of files open', async function (t) {
    const {there} = await copies_run(t, {
        laptop: {'/home/user/a.txt': ['mine', FRIDAY], '/home/user/b.txt': ['b', MONDAY], '/home/user/kit/c.txt': ['c', MONDAY], '/home/user/new/d.txt': ['d', MONDAY]},
        server: {'/srv/a.txt': ['theirs', MONDAY], '/srv/kit/c.txt': ['theirs', FRIDAY], '/srv/other.txt': ['x', MONDAY]},
    });
    const known = await there(['/home/user/a.txt', '/home/user/b.txt', '/home/user/kit'], '/srv');
    assert.deepStrictEqual([known.files, known.there, known.newer, known.taken, known.names.map(v => v.path)], [3, 2, 1, ['a.txt'], ['kit/c.txt', 'a.txt']]);
    const open = await there(['/home/user/a.txt', '/home/user/new'], '/srv');
    assert.deepStrictEqual([open.files, open.there], [null, 1]);
});

test('of thousands only the first are named, and all are counted', async function (t) {
    const here = {};
    const over = {};
    for (let i = 0; i < 300; i++) {
        here[`/home/user/kit/${i}.txt`] = ['a', MONDAY];
        over[`/srv/kit/${i}.txt`] = ['bb', (i === 299) ? FRIDAY : MONDAY - 1000*3600];
    }
    const {there} = await copies_run(t, {laptop: here, server: over});
    const said = await there('/home/user/kit', '/srv');
    assert.deepStrictEqual([said.files, said.there, said.newer, said.names.length, said.names[0].path], [300, 300, 1, 50, 'kit/299.txt']);
});

test('a file where the copy has a folder, or the other way round, is said for what it is', async function (t) {
    const {there} = await copies_run(t, {
        laptop: {'/home/user/kit/a.txt': ['a', MONDAY], '/home/user/plan': ['a file', MONDAY]},
        server: {'/srv/kit': ['a file named kit', MONDAY], '/srv/plan/x.txt': ['x', MONDAY]},
    });
    const kit = await there('/home/user/kit', '/srv');
    assert.deepStrictEqual([kit.files, kit.there, kit.taken, kit.names], [1, 1, ['kit'], [{path: 'kit', kind: 'file', size: 16, mtime_ms: MONDAY, from: null, standing: 'other'}]]);
    assert.deepStrictEqual((await there('/home/user/plan', '/srv')).names.map(v => [v.path, v.kind]), [['plan', 'dir']]);
});

test('asked to leave what is there, a copy brings the rest alone and counts what stayed', async function (t) {
    const {disks, copied} = await copies_run(t, {
        laptop: {'/home/user/kit/a.txt': ['mine', MONDAY], '/home/user/kit/deep/b.txt': ['mine', MONDAY], '/home/user/kit/c.txt': ['mine', MONDAY]},
        server: {'/srv/kit/a.txt': ['theirs', FRIDAY], '/srv/kit/deep/b.txt': ['theirs', FRIDAY]},
    });
    const kept = await copied('/home/user/kit', '/srv', 'keep');
    assert.deepStrictEqual([kept.phase, kept.files, kept.files_done, kept.kept, kept.said], ['ok', 1, 1, 2, '']);
    assert.deepStrictEqual(disks.server.texts(), {'/srv/kit/a.txt': 'theirs', '/srv/kit/c.txt': 'mine', '/srv/kit/deep/b.txt': 'theirs'});

    const over = await copied('/home/user/kit', '/srv');
    assert.deepStrictEqual([over.phase, over.files_done, over.kept], ['ok', 3, 0], 'a copy that is told nothing writes over, as it always did');
    assert.strictEqual(disks.server.texts()['/srv/kit/a.txt'], 'mine');
});

test('a file alone that is there already stays, and the copy is over at once', async function (t) {
    const {disks, copied} = await copies_run(t, {
        laptop: {'/home/user/report.txt': ['as of Monday', MONDAY]},
        server: {'/srv/docs/report.txt': ['as of Friday', FRIDAY]},
    });
    const kept = await copied('/home/user/report.txt', '/srv/docs', 'keep');
    assert.deepStrictEqual([kept.phase, kept.kept, kept.received], ['ok', 1, 0]);
    assert.strictEqual(disks.server.texts()['/srv/docs/report.txt'], 'as of Friday');
});

test('a disk away, a word that is no answer and a machine that is not known are refused in words', async function (t) {
    const {ask} = await copies_run(t, {laptop: {'/home/user/a.txt': ['a', MONDAY]}, server: null});
    const from = {disk: 'laptop', dir: '/home/user', names: ['a.txt']};
    const to = {disk: 'server', dir: '/srv'};
    assert.deepStrictEqual(await ask('/there', {from, to}), [502, {error: 'server cannot be reached'}]);
    assert.deepStrictEqual(await ask('/there', {from, to: {disk: 'nobody', dir: '/srv'}}), [400, {error: 'a copy goes into a folder of a disk: to.disk, to.dir'}]);
    assert.deepStrictEqual(await ask('', {from: {disk: 'laptop', path: '/home/user/a.txt'}, to, there: 'ask me'}), [400, {error: 'what is there already is written over, "over", or left as it is, "keep"'}]);
    for (const names of [undefined, [], ['../a.txt'], [''], [7], 'a.txt']) {
        assert.deepStrictEqual(await ask('/there', {from: {disk: 'laptop', dir: '/home/user', names}, to}), [400, {error: 'what is there already is asked of names of one folder of a disk: from.disk, from.dir, from.names'}]);
    }
});

// A queue between the disks given, its API served, and what a test asks of them: there(paths,
// dir) asks what of copies from one folder of the laptop into one of the server is there,
// copied(path, dir, there) makes one and waits till it is over, ask(tail, body) is a request
async function copies_run(t, given)
{
    const disks = {};
    for (const [name, files] of Object.entries(given)) {
        disks[name] = (files === null) ? null : disk_of(files);
    }
    const queue = transfer_queue({disk_of: (name, within) => (within === undefined) ? disks[name] : disk_within(disks[name], within)});
    const server = http.createServer(function (req, res) {
        file_manager_transfers_serve(req, res, {queue, tail: req.url.slice('/transfers'.length), disk_known: v => (disks[v] !== undefined)});
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    t.after(() => new Promise(v => server.close(v)));
    async function ask(tail, body) {
        const answer = await fetch(`http://127.0.0.1:${server.address().port}/transfers${tail}`, {method: 'POST', body: JSON.stringify(body)});
        return [answer.status, await answer.json()];
    }
    async function there(asked, dir) {
        const names = [].concat(asked);
        const [status, said] = await ask('/there', {from: {disk: 'laptop', dir: path.posix.dirname(names[0]), names: names.map(v => path.posix.basename(v))}, to: {disk: 'server', dir}});
        assert.strictEqual(status, 200, JSON.stringify(said));
        return said;
    }
    async function copied(asked, dir, word) {
        const [status, said] = await ask('', {from: {disk: 'laptop', path: asked}, to: {disk: 'server', dir}, there: word});
        assert.strictEqual(status, 200, JSON.stringify(said));
        const item = queue.items.find(v => v.id === said.id);
        for (let i = 0; (i < 200) && (['ok', 'error', 'cancelled'].includes(item.phase) === false); i++) {
            await new Promise(v => setTimeout(v, 10));
        }
        return item;
    }
    return {disks, queue, ask, there, copied};
}

// A disk in memory, {path: [text, date]}, that answers what the queue asks of a machine: a
// folder is there when a file is under it
function disk_of(given)
{
    const held = new Map();
    for (const [name, [text, mtime_ms]] of Object.entries(given)) {
        held.set(name, {text, mtime_ms});
    }
    const parts = new Map();
    function under(dir) {
        return Array.from(held.keys()).filter(v => v.startsWith((dir === '/') ? '/' : `${dir}/`)).sort();
    }
    return {
        texts: () => Object.fromEntries(Array.from(held.keys()).sort().map(v => [v, held.get(v).text])),
        can: v => ['folder_copy', 'tar_put'].includes(v),
        stat: async function (asked) {
            if (held.has(asked)) {
                return {kind: 'file', size: held.get(asked).text.length, mtime_ms: held.get(asked).mtime_ms, mode: 0o644};
            }
            if (under(asked).length > 0) {
                return {kind: 'dir', size: 4096, mtime_ms: MONDAY, mode: 0o755};
            }
            throw new Error(`ENOENT: no such file or directory, stat '${asked}'`);
        },
        list: async function (dir) {
            if (under(dir).length === 0) {
                throw new Error(`ENOENT: no such file or directory, scandir '${dir}'`);
            }
            const items = new Map();
            for (const [name, ...rest] of under(dir).map(v => v.slice(dir.length + 1).split('/'))) {
                const file = held.get(`${dir}/${name}`);
                items.set(name, (rest.length > 0) ? {name, kind: 'dir', size: null, mtime_ms: MONDAY} : {name, kind: 'file', size: file.text.length, mtime_ms: file.mtime_ms});
            }
            return {path: dir, items: Array.from(items.values())};
        },
        tree: function (dir) {
            const lines = [{type: 'start', path: dir}];
            for (const name of under(dir)) {
                lines.push({type: 'file', path: name.slice(dir.length + 1), size: held.get(name).text.length, mtime_ms: held.get(name).mtime_ms, mode: 0o644});
            }
            lines.push({type: 'end'});
            return stream.Readable.from([Buffer.from(lines.map(v => `${JSON.stringify(v)}\n`).join(''))]);
        },
        mkdir: async () => ({created: true}),
        read: (asked, range) => stream.Readable.from([Buffer.from(held.get(asked).text).subarray(range.start, range.end + 1)]),
        tar: (dir, names) => stream.Readable.from([tar_of(names.map(v => ({name: v, text: held.get(path.posix.join(dir, v)).text})))]),
        write_tar: async function (dir, source) {
            const parser = tar_parser();
            const out = {files: 0, bytes: 0};
            let file = null;
            for await (const chunk of source) {
                for (const piece of parser.push(chunk)) {
                    if (piece.type === 'file') {
                        file = {path: path.posix.join(dir, piece.name), text: ''};
                    }
                    if (piece.type === 'data') {
                        file.text += piece.bytes.toString();
                        out.bytes += piece.bytes.length;
                    }
                    if (piece.type === 'file_end') {
                        held.set(file.path, {text: file.text, mtime_ms: MONDAY});
                        out.files++;
                    }
                }
            }
            return out;
        },
        part_stat: async (dir, name, id) => ({received: (parts.get(id) || '').length}),
        part_write: async function (dir, name, id, offset, source) {
            let text = (parts.get(id) || '').slice(0, offset);
            for await (const chunk of source) {
                text += chunk.toString();
            }
            parts.set(id, text);
            return {received: text.length};
        },
        part_finish: async function (dir, name, id, size) {
            held.set(`${dir}/${name}`, {text: parts.get(id), mtime_ms: MONDAY});
            parts.delete(id);
            return {path: `${dir}/${name}`, bytes: size};
        },
        part_remove: async () => ({}),
    };
}

// The disk a folder's copy is written through: every path is told to it from that folder
function disk_within(disk, within)
{
    function full(name) {
        return path.posix.join(within, name);
    }
    return Object.assign({}, disk, {
        stat: v => disk.stat(full(v)),
        write_tar: (dir, source) => disk.write_tar(full(dir), source),
        part_finish: (dir, name, id, size) => disk.part_finish(full(dir), name, id, size),
    });
}

// A tar of small files, as tar writes one: a header of 512 bytes, the text, zeros up to the next 512
function tar_of(files)
{
    const blocks = [];
    for (const file of files) {
        const header = Buffer.alloc(512);
        header.write(file.name, 0);
        header.write('0000644\0', 100);
        header.write(`${file.text.length.toString(8).padStart(11, '0')}\0`, 124);
        header.write(`${Math.round(MONDAY/1000).toString(8).padStart(11, '0')}\0`, 136);
        header.write('        0', 148);
        header.write('ustar\0' + '00', 257);
        const sum = header.reduce((v, vv) => v + vv, 0);
        header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
        blocks.push(header, Buffer.from(file.text.padEnd(Math.ceil(file.text.length/512)*512, '\0')));
    }
    blocks.push(Buffer.alloc(1024));
    return Buffer.concat(blocks);
}
