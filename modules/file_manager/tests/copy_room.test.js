const assert = require('assert');
const path = require('path');
const stream = require('stream');
const tar_parser = require('../server/tar_parser');
const test = require('node:test');
const transfer_queue = require('../server/transfer_queue');

// Until then a copy bigger than the disk went on until that was full to its last byte, and ended
// with ENOSPC
test('a folder that does not fit is asked about before its first byte goes, and nothing of it goes when that is refused', async function () {
    const {queue, server} = rig_make({films: files_of(5, 30)}, {size: 100});
    const [item] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['films']}, {disk: 'server', dir: '/srv'});
    await until(() => item.phase === 'asks');
    assert.deepStrictEqual(asked_of(item), {bytes_free: 100, inodes_free: null, bytes: 151, files: 5, fit_bytes: 90, fit_files: 3, fits: false}, 'its folder takes a block, one byte here');
    assert.deepStrictEqual(server.names(), []);
    queue.cancel(item.id);
    assert.deepStrictEqual([item.phase, item.began_ms, server.names(), queue.items.filter(v => v.phase === 'asks').length], ['cancelled', null, [], 0]);
});

test('told to bring what fits, it does, in the order they go, and says what did not', async function () {
    const {queue, server} = rig_make({films: Object.assign(files_of(2, 40), {'f3-big': 80, 'f4-small': 10})}, {size: 100});
    const [item] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['films']}, {disk: 'server', dir: '/srv'});
    await until(() => item.phase === 'asks');
    assert.deepStrictEqual([item.short.fit_files, item.short.fit_bytes], [3, 90], 'one too big is passed over, and those after it that fit go');
    assert.strictEqual(queue.fit(item.id), true);
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual(server.names(), ['/srv/films/f1', '/srv/films/f2', '/srv/films/f4-small']);
    assert.deepStrictEqual([item.said, item.files, item.size, item.left.names], ['1 file skipped: no space', 3, 90, [{path: 'f3-big', said: 'no room for it'}]]);
    assert.strictEqual(queue.fit(item.id), false, 'asked no more');
});

// Three things ticked, two of which fit: the first of them would be there before the question came
test('what is ticked together is weighed together, and asks once for all of it', async function () {
    const {queue, server} = rig_make({a: files_of(1, 40), b: files_of(1, 40), 'c.iso': 40}, {size: 100});
    const items = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['a', 'b', 'c.iso']}, {disk: 'server', dir: '/srv'});
    await until(() => items.every(v => v.phase === 'asks'));
    assert.deepStrictEqual(items.map(v => asked_of(v).bytes), [122, 122, 122]);
    assert.deepStrictEqual(server.names(), []);
    queue.fit(items[1].id);
    await until(() => items.every(v => ['ok', 'error'].includes(v.phase)));
    assert.deepStrictEqual(items.map(v => [v.name, v.phase, v.said]), [['a', 'ok', ''], ['b', 'ok', ''], ['c.iso', 'error', 'no room for it']]);
    assert.deepStrictEqual(server.names(), ['/srv/a/f1', '/srv/b/f1']);
});

test('one that fits goes without a word, and one that asks holds up nobody behind it', async function () {
    const {queue, server} = rig_make({big: files_of(3, 50), small: files_of(2, 10)}, {size: 100});
    const [big] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['big']}, {disk: 'server', dir: '/srv'});
    const [small] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['small']}, {disk: 'server', dir: '/srv'});
    await until(() => small.phase === 'ok');
    assert.deepStrictEqual([big.phase, small.short, server.names()], ['asks', null, ['/srv/small/f1', '/srv/small/f2']]);
});

// Copied over itself after a few changes, a folder needs the room of what is new in it
test('what a copy writes over gives its room back', async function () {
    const there = Object.fromEntries(Object.entries(files_of(3, 30)).map(v => [`/srv/films/${v[0]}`, v[1]]));
    const {queue} = rig_make({films: files_of(3, 30)}, {size: 130, held: there});
    const [over] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['films']}, {disk: 'server', dir: '/srv'});
    await until(() => ['ok', 'asks', 'error'].includes(over.phase));
    assert.deepStrictEqual([over.phase, over.said], ['ok', '']);
});

test('the room is held against the copies before it in line as well, when they go to the same disk', async function () {
    const {queue, laptop} = rig_make({a: files_of(1, 60), b: files_of(1, 60)}, {size: 100});
    laptop.shut();
    const [first] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['a']}, {disk: 'server', dir: '/srv'});
    const [second] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['b']}, {disk: 'server', dir: '/srv'});
    await until(() => second.phase === 'asks');
    assert.deepStrictEqual([second.short.bytes_free, second.short.fit_files], [40, 0]);
    laptop.open();
    await until(() => first.phase === 'ok');
});

// A person frees some room and comes back to the question: it is no longer true
test('a question is held to the room there is now, and goes on only when a person says so', async function () {
    const {queue, server} = rig_make({films: files_of(5, 30)}, {size: 100});
    const [item] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['films']}, {disk: 'server', dir: '/srv'});
    await until(() => item.phase === 'asks');
    server.size = 1000;
    item.short.looked_ms = 0;
    queue.look();
    await until(() => item.short.fits);
    assert.deepStrictEqual([item.phase, item.short.bytes_free], ['asks', 1000]);
    queue.fit(item.id);
    await until(() => item.phase === 'ok');
    assert.deepStrictEqual([server.names().length, item.said], [5, '']);
});

test('a disk short of inodes asks as well, and one that cannot say its room lets everything go', async function () {
    const short = rig_make({many: files_of(8, 1)}, {size: 1000, inodes: 5});
    const [item] = short.queue.add_names({disk: 'laptop', dir: '/home/user', names: ['many']}, {disk: 'server', dir: '/srv'});
    await until(() => item.phase === 'asks');
    assert.deepStrictEqual([item.short.inodes_free, item.short.fit_files], [5, 4], 'the folder is one too');

    const mute = rig_make({films: files_of(2, 10)}, {size: 100});
    delete mute.server.disk.room;
    const [free] = mute.queue.add_names({disk: 'laptop', dir: '/home/user', names: ['films']}, {disk: 'server', dir: '/srv'});
    await until(() => free.phase === 'ok');
});

// 20,000 files of 100 bytes are 2 MB by their sizes, and 80 on the disk: they were let go with 8 MB
// free, and ended with ENOSPC and none left
test('a file takes whole blocks of the disk, and a folder one, however small it is', async function () {
    const {queue} = rig_make({tiny: Object.assign(files_of(6, 100), {'deep/f7': 5000, 'late/a': 100, 'late/b': 100})}, {size: 8*4096, block: 4096});
    const [item] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['tiny']}, {disk: 'server', dir: '/srv'});
    await until(() => ['asks', 'ok', 'error'].includes(item.phase));
    assert.deepStrictEqual([item.phase, item.short.bytes, item.short.fit_files], ['asks', 13*4096, 4], 'eight small ones, two blocks for the big one, and three folders, each once; the big one goes first');
});

test('a question is still there after a restart of the host, and answered then', async function () {
    const records = new Map();
    const store = store_make(records);
    const {queue, disks} = rig_make({films: files_of(5, 30)}, {size: 100, store});
    const [item] = queue.add_names({disk: 'laptop', dir: '/home/user', names: ['films']}, {disk: 'server', dir: '/srv'});
    await until(() => (item.phase === 'asks') && (records.get(item.id).record.phase === 'asks'));
    const again = transfer_queue({disk_of: v => disks[v].disk, store: store_make(records), block_bytes: 1});
    const same = again.items.find(v => v.id === item.id);
    assert.deepStrictEqual([same.phase, asked_of(same)], ['asks', asked_of(item)]);
    again.fit(same.id);
    await until(() => same.phase === 'ok');
    assert.deepStrictEqual([same.files, same.said], [3, '2 files skipped: no space']);
});

// {f1: size, f2: size, …}
function files_of(count, size)
{
    return Object.fromEntries(Array.from({length: count}, (v, i) => [`f${i + 1}`, size]));
}

function asked_of(item)
{
    const {bytes_free, inodes_free, bytes, files, fit_bytes, fit_files, fits} = item.short;
    return {bytes_free, inodes_free, bytes, files, fit_bytes, fit_files, fits};
}

// A laptop with these names in /home/user, {name: size} or {name: {file: size}}, and a server whose
// disk holds `size` bytes, some of them taken, in blocks of so many
function rig_make(names, {size, inodes, held, store, block})
{
    const here = {};
    for (const [name, value] of Object.entries(names)) {
        for (const [file, bytes] of ((typeof value === 'number') ? [['', value]] : Object.entries(value))) {
            here[path.posix.join('/home/user', name, file)] = bytes;
        }
    }
    const disks = {laptop: disk_make(here, Infinity, null), server: disk_make(held || {}, size, (inodes === undefined) ? null : inodes)};

    function disk_of(name, within) {
        return (within === undefined) ? disks[name].disk : within_make(disks[name].disk, within);
    }

    return {queue: transfer_queue({disk_of, store, block_bytes: block || 1}), disks, laptop: disks.laptop, server: disks.server};
}

// A disk in memory that is full once its files are `size` bytes together: a write past that ends as
// it does on a real one. shut() holds what is read from it until open()
function disk_make(given, size, inodes)
{
    const held = new Map(Object.entries(given));
    const out = {size, names};
    let gate = Promise.resolve();
    out.shut = function () {
        gate = new Promise(function (resolve) {
            out.open = resolve;
        });
    };

    function names() {
        return Array.from(held.keys()).sort();
    }

    function put(name, bytes) {
        const taken = Array.from(held.values()).reduce((sum, v) => sum + v, 0) - (held.has(name) ? held.get(name) : 0);
        if (taken + bytes > out.size) {
            throw new Error('ENOSPC: no space left on device, write');
        }
        held.set(name, bytes);
    }

    function under(dir) {
        return names().filter(v => v.startsWith(`${dir}/`));
    }

    out.disk = {
        can: v => ['folder_copy', 'tar_put'].includes(v),
        room: async () => ({bytes_free: out.size - Array.from(held.values()).reduce((sum, v) => sum + v, 0), inodes_free: inodes, dev: 1}),
        stat: async function (asked) {
            if (held.has(asked)) {
                return {kind: 'file', size: held.get(asked), mtime_ms: 1000, mode: 0o644};
            }
            if (under(asked).length > 0) {
                return {kind: 'dir', size: 0, mtime_ms: 1000, mode: 0o755};
            }
            throw new Error(`ENOENT: no such file or directory, stat '${asked}'`);
        },
        tree: function (dir) {
            const lines = [{type: 'start', path: dir}].concat(under(dir).map(v => ({type: 'file', path: v.slice(dir.length + 1), size: held.get(v), mtime_ms: 1000, mode: 0o644})), [{type: 'end'}]);
            return stream.Readable.from([Buffer.from(lines.map(v => `${JSON.stringify(v)}\n`).join(''))]);
        },
        mkdir: async () => ({created: true}),
        read: (asked, range) => stream.Readable.from(later(() => Buffer.alloc(range.end - range.start + 1, 'x'))),
        tar: (dir, names) => stream.Readable.from(later(() => tar_of(names.map(v => [v, held.get(path.posix.join(dir, v))])))),
        write_tar: (dir, source) => tar_read(source, (name, bytes) => put(path.posix.join(dir, name), bytes)),
        part_stat: async () => ({received: 0}),
        part_write: async function (dir, name, id, offset, source) {
            let received = offset;
            for await (const chunk of source) {
                received += chunk.length;
            }
            return {received};
        },
        part_finish: async function (dir, name, id, bytes) {
            put(path.posix.join(dir, name), bytes);
            return {path: path.posix.join(dir, name), bytes};
        },
        part_remove: async () => ({}),
    };

    async function* later(make) {
        await gate;
        yield make();
    }

    return out;
}

// The files of a tar given to `put`, and what came: {files, bytes}
async function tar_read(source, put)
{
    const parser = tar_parser();
    const out = {files: 0, bytes: 0};
    for await (const chunk of source) {
        for (const piece of parser.push(chunk).filter(v => (v.type === 'file'))) {
            put(piece.name, piece.size);
            out.files++;
            out.bytes += piece.size;
        }
    }
    return out;
}

// The same disk kept within a folder, its paths told from there
function within_make(disk, within)
{
    function full(name) {
        return path.posix.join(within, name);
    }

    return Object.assign({}, disk, {
        stat: v => disk.stat(full(v)),
        write_tar: (dir, source) => disk.write_tar(full(dir), source),
        part_finish: (dir, name, id, bytes) => disk.part_finish(full(dir), name, id, bytes),
    });
}

// A tar of files of so many bytes: 512-byte headers, their sizes in octal
function tar_of(files)
{
    const blocks = [];
    for (const [name, size] of files) {
        const header = Buffer.alloc(512);
        header.write(name, 0);
        header.write('0000644\0', 100);
        header.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
        header.write('00000000001\0', 136);
        header.write('        ', 148);
        header.write('0', 156);
        header.write('ustar\0' + '00', 257);
        header.write(`${header.reduce((sum, v) => sum + v, 0).toString(8).padStart(6, '0')}\0 `, 148);
        blocks.push(header, Buffer.alloc(Math.ceil(size/512)*512, 'x').fill(0, size));
    }
    return Buffer.concat(blocks.concat([Buffer.alloc(1024)]));
}

// What the queue keeps over a restart, in memory: {<id>: {record, steps}}
function store_make(records)
{
    function copy(value) {
        return JSON.parse(JSON.stringify(value));
    }

    return {
        read: () => ({records: Array.from(records.values(), v => copy(v.record)), paused: false}),
        sweep: () => null,
        record_write: function (id, record) {
            records.set(id, Object.assign({steps: []}, records.get(id), {record: copy(record)}));
        },
        record_remove: v => records.delete(v),
        paused_write: () => null,
        walk_write: async function (id, steps) {
            records.set(id, Object.assign({record: {}}, records.get(id), {steps: copy(steps)}));
        },
        walk_remove: () => null,
        walk_lines: async function* (id) {
            yield* copy(records.get(id).steps);
        },
    };
}

async function until(ready)
{
    const end = Date.now() + 5000;
    while (ready() === false) {
        if (Date.now() > end) {
            throw new Error('never');
        }
        await new Promise(v => setTimeout(v, 5));
    }
}
