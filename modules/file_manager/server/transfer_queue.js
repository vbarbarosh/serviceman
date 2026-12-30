const crypto = require('crypto');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const object_from_line = require('../../../src/helpers/object_from_line');
const path = require('path');
const stream = require('stream');
const tar_parser = require('./tar_parser');
const transfer_fit = require('./transfer_fit');

// A part of a copy between two disks. The link to a disk has no body limit, so a part is only
// how much a dropped connection costs.
const PART_BYTES = 32*1024*1024;

// The longest pause between two tries, in seconds; the first is one, then two, four…
const RETRY_MAX_S = 30;

// Errors that trying again will not change: a file that is not there, or may not be read, or
// got shorter than it was weighed, a name or a size the disk does not take, a walk that names a
// path outside its folder. An error that says so itself, error.lasting, is one too: a host that
// cannot keep a disk within a folder, a path that leads out of the folder.
const RE_LASTING = /ENOENT|EACCES|EPERM|EROFS|EISDIR|ENOTDIR|ENOSPC|ENAMETOOLONG|EINVAL|EILSEQ|EFBIG|a name of its own|not copied yet|into itself|cannot list a whole tree|is there already|no path under it|got shorter while it was copied/;

// What a disk says of a path nothing stands at
const RE_NOT_THERE = /ENOENT|ENOTDIR/;

// What a disk kept within a folder says of a path that is not inside it (disk_kept): EACCES,
// the path as JSON, `is outside`. A file that may not be written says EACCES in other words.
const RE_OUTSIDE = /EACCES: ("(?:[^"\\]|\\.)*") is outside\b/;

// A file of a folder up to this size goes with others in one tar; a bigger one goes alone, in
// parts, so a link that drops costs a part of it and not the whole. A file no bigger than a part
// would go in one part anyway, and alone it costs three calls and a pause between it and the
// next: a folder of songs went one at a time.
const SMALL_FILE_BYTES = 32*1024*1024;
// How much one tar of small files carries at most, in bytes and in names
const BATCH_BYTES = 64*1024*1024;
const BATCH_NAMES = 1000;
// How many links, or empty folders, the disk copied to is asked to make at once: each waits for
// that disk's answer, and one after the other thousands of them to a far machine take minutes
const MADE_AT_ONCE = 100;
// The names left out of a folder's copy that are kept by name; past these, only counted
const LEFT_KEPT = 20;

// What is said of a file that did not fit
const NO_ROOM = 'no room for it';

// How many of the files a copy would write over are named before it is asked for; all are counted
const THERE_NAMED = 50;

// How far two dates of one file may be apart and still be the same: a tar carries whole seconds,
// and some disks keep every other one
const SAME_DATE_MS = 2000;

// How much of a path a walk's refusal says: the reason is kept with the copy, logged, and sent
// to every page that lists the copies, and a walk may name a path of any length
const PATH_SAID_CHARS = 200;

// How much older than its finish a file may look and still be the one that finish made
const FINISH_SLACK_MS = 10*60*1000;

// How long the bytes of a copy may stand still before the step is cut and tried again, as a
// dropped link would cut it. A link that stays up and carries nothing never fails by itself:
// a copy waited on one for minutes, Pause and Cancel its only way out. Uploads from a page
// wait as long (upload_queue).
const STALL_MS = 30*1000;

// How many steps go through the host, at most, before a disk that did not answer the other is
// asked for the straight way again
const AWAY_STEPS_MAX = 63;

// The speed across a copy, for its graph: sampled every second, as how fast the last three
// seconds went; past the most points kept, every other one goes
const SAMPLE_MS = 1000;
const SAMPLE_SPAN_MS = 3000;
const SAMPLES_MAX = 400;

// What a file takes of a disk is whole blocks, and nearly every one has them this big
const BLOCK_BYTES = 4096;

// How long what a question says of the room stands, while a page looks at it, before the disk is
// asked again
const ROOM_LOOK_MS = 3000;

const PHASES = ['waiting', 'asks', 'copying', 'retrying', 'paused', 'ok', 'cancelled', 'error'];

// What a copy written down has in each field (item_keep), and what a step of its folder's walk
// has, as they are held to when a host that starts again reads them (shape_fits)
const RECORD = {
    from: {disk: 'text', path: 'text'},
    to: {disk: 'text', dir: 'text'},
    id: 'text',
    place: 'number',
    name: 'text',
    size: 'number?',
    received: 'number',
    files: 'number?',
    files_done: 'number',
    left: {links: 'number', others: 'number', unread: 'number', names: [{path: 'text', said: 'text'}]},
    began_at: 'number?',
    began_ms: 'number?',
    ended_ms: 'number?',
    paused_ms: 'number',
    paused_at: 'number?',
    samples: [{x: 'number', y: 'number'}],
    now: shape_or_null({label: 'text', size: 'number?', done: 'number'}),
    wait_s: 'number',
    piece: shape_or_null({from_path: 'text', dir: 'text', name: 'text', path: 'text', id: 'text', size: 'number', mode: 'number?', mtime_ms: 'number?', received: 'number', finish_sent_at: 'number?'}),
    walk: shape_or_null({at: 'number', steps: 'number', bytes_done: 'number', done: 'number?', left: 'flag?', stalled: 'flag?'}),
    without: ['text'],
    short: shape_or_null({copies: 'number', bytes_free: 'number', inodes_free: 'number?', bytes: 'number', files: 'number', fit_bytes: 'number', fit_files: 'number', fits: 'flag', looked_ms: 'number'}),
};
const STEP = {
    file: {path: 'text', size: 'number', mode: 'number?', mtime_ms: 'number?'},
    names: ['text'],
    links: [{path: 'text', target: 'text'}],
    dirs: [{path: 'text', mode: 'number'}],
};

// Copies of files and folders from one disk to another, run by the server and not by a page:
// a page may close, the copy goes on. One copy at a time, in the order they were asked for. A
// file goes in parts, and a disk that drops is waited for and asked where the file stands, so
// the copy carries on from there. A folder is walked on the disk it comes from first; then its
// small files go in tars of many, its big ones in parts, its links last, and a drop carries on
// from the step it reached. Each copy is weighed as soon as it is asked for, a folder walked,
// so a page counts every copy in line and not only the one under way.
//
// Pause stops the copy under way where it is, as a dropped link would, and starts no other;
// Resume carries it on from where the disk says it stands.
//
// Weighed, a copy is held against the room there is where it goes, with all that was asked for
// together with it (add_names): when they do not fit, not a byte of them goes. They stand in line
// with a question, phase `asks`, and what is behind them goes on; fit brings what fits of them, and
// cancel nothing. On its turn a copy is held against the room once more, since an hour may have
// passed. A disk that cannot say its room, room(dir), lets everything go.
//
//     options = {disk_of, log, part_bytes}
//     disk_of(name, within, exact)   the disk of that name, or null while it cannot be reached. With
//                          `within`, a folder, the same disk kept within it, for a folder's
//                          copy (disk_kept); a host that cannot keep it so throws, saying why.
//                          With `exact`, it gives each file it writes the mode it had
//     straight_of(from, to)    whether the bytes of a copy may go from the one disk straight to the
//                          other, past this host: {peer, why}. why is '' when they may, and the
//                          reason in words when not; peer, where the disk copied from is reached
//                          by the other, as part_fetch and tar_fetch take it, null for a copy
//                          within one disk. Without straight_of every byte goes through here
//     log(event, fields)   what was done, for the host's own log
//     part_bytes           how big a part is; 32 MB by default
//     small_bytes          how big a file of a folder may be and still go in a tar; 32 MB
//     stall_ms             how long its bytes may stand still before a step is cut; 30 s
//     block_bytes          how big a block of the disk copied to is, for what fits on it; 4 KB
//     store                where the queue is kept over a restart of the host (transfer_store):
//                          the copies in it are here again at once, and go on from the step and
//                          the part they reached. Without it a restart forgets them
//
// A disk may say what its agent does already, can(feature): a disk without can, or one that
// cannot do folder_copy, gets a folder file by file, without its links. A disk that writes
// bytes may say how many of them it took, as they go: write_tar(dir, source, taken) and
// part_write(..., source, taken) call taken(bytes). Bytes coming in or bytes taken, either is
// the copy moving; neither for stall_ms, and the step is cut and goes on from where it stood.
// A step is cut by an error of its source, which ends the write whenever it comes, after the
// source's last byte too.
//
// A disk whose copies may go straight has copy_grant(id, secret, path) and copy_grant_end(id),
// which open one file or folder of it to the other disk and shut it, and part_fetch(source, dir,
// name, id, offset, heard) and tar_fetch(source, dir, heard), which bring a step from there by
// itself: {answer, destroy}, as straight_step says.
//
// The queue is {items, paused, there(from, to), add(from, to, keep, more), add_names({disk, dir,
// names}, to, keep), fit(id), look(), cancel(id), clear(), pause(), resume()}, where from is {disk, path} and to is {disk, dir}, or {disk, dir, name} to
// land under another name than its own. A copy writes over the files that are there already; with
// keep they stay as they are, and it brings the rest. there tells, before any copy is asked for,
// which files of some names of a folder these are (there_read).
//
// more is {exact, without}, for a copy that is to stand in the place of what it copies. An exact
// copy gives every file and folder the mode it had, a private one stays private, and one name it
// cannot read ends it for good where another copy leaves that name out: a copy that lacks a file
// is not the same. `without` are the folders of it that go another way, paths under it, left out.
//
// A folder a container writes, or a docker volume, goes as a box: from {disk, path, box: true} to
// {disk, dir, box: {labels}}, the path and the dir being where it is on each. It is one tar, read
// and written as root by docker on the two machines, so each file keeps its owner; whole or not at
// all: a try that failed goes again from the start (box_copy). Its disks have box_size(path),
// box_tar(path), box_write(target, source, taken) and box_fetch(source, target, heard).
function transfer_queue(options)
{
    const log = (options.log === undefined) ? function () {} : options.log;
    const out = {items: [], running: false, paused: false};
    const ctx = {
        disk_of: options.disk_of,
        straight_of: options.straight_of,
        // The straight way of each copy under way, by its id: {secret, off, away, skip} (straight_open).
        // Kept here and not with the copy, so its secret is in nothing that is shown.
        straight: new Map(),
        log,
        part_bytes: (options.part_bytes === undefined) ? PART_BYTES : options.part_bytes,
        small_bytes: (options.small_bytes === undefined) ? SMALL_FILE_BYTES : options.small_bytes,
        stall_ms: (options.stall_ms === undefined) ? STALL_MS : options.stall_ms,
        block_bytes: (options.block_bytes === undefined) ? BLOCK_BYTES : options.block_bytes,
        queue: out,
        weighed: Promise.resolve(),

        // The looks at the room under way, by what was asked for together
        looks: new Map(),
        store: options.store,
    };
    out.there = function (from, to) {
        return there_read(from, to, ctx);
    };
    function put(item) {
        item.place = 1 + Math.max(0, ...out.items.map(v => v.place));
        out.items.push(item);
        item_keep(item, ctx);
        // One copy weighed after the other, beside the one under way: a page counts it at once
        ctx.weighed = ctx.weighed.then(() => weigh(item, ctx)).catch(function () {});
        return item;
    }

    out.add = function (from, to, keep = false, more = {}) {
        const item = put(Object.assign(item_make(from, to), {keep, exact: (more.exact === true), without: (more.without === undefined) ? [] : more.without}));
        ctx.weighed = ctx.weighed.then(() => batch_asks(item, ctx)).catch(ignore);
        queue_run(out, ctx);
        return item;
    };

    // Names of one folder, ticked together: a copy each, and one question for all of them
    out.add_names = function (from, to, keep = false) {
        const batch = crypto.randomBytes(8).toString('hex');
        const items = from.names.map(v => put(Object.assign(item_make({disk: from.disk, path: path.posix.join(from.dir, v)}, to), {keep, batch})));
        ctx.weighed = ctx.weighed.then(() => batch_asks(items[0], ctx)).catch(ignore);
        queue_run(out, ctx);
        return items;
    };

    // The answer to a question: what fits of all that was asked for with this one goes on in line
    out.fit = function (id) {
        const found = out.items.find(v => (v.id === id) && (v.phase === 'asks'));
        if (found === undefined) {
            return false;
        }
        for (const item of out.items.filter(v => (v.batch === found.batch) && (v.phase === 'asks'))) {
            Object.assign(item, {fit: true, phase: 'waiting', short: null, said: ''});
            item_keep(item, ctx);
        }
        queue_run(out, ctx);
        return true;
    };

    // Somebody looks at the list: what its questions say of the room is held to what there is now
    out.look = function () {
        for (const item of out.items.filter(v => (v.phase === 'asks') && (Date.now() - v.short.looked_ms >= ROOM_LOOK_MS))) {
            item.short.looked_ms = Date.now();
            batch_asks(item, ctx).catch(ignore);
        }
    };
    out.cancel = function (id) {
        const item = out.items.find(v => v.id === id);
        if (item === undefined) {
            return false;
        }
        item.cancelled = true;
        if ((item.phase === 'waiting') || (item.phase === 'asks')) {
            item.phase = 'cancelled';
        }
        item_keep(item, ctx);
        if (item.wake !== undefined) {
            item.wake();
        }
        if (item.abort !== undefined) {
            item.abort();
        }
        // Nothing left to carry on: the next copy asked for starts, rather than waiting paused
        if (out.items.some(v => (v.cancelled === false) && going(v)) === false) {
            out.paused = false;
            paused_keep(ctx);
        }
        return true;
    };
    // What is over is taken off the list; what is still on its way stays
    out.clear = function () {
        for (const item of out.items.filter(v => going(v) === false)) {
            item_forget(item, ctx);
        }
        out.items = out.items.filter(going);
    };
    // Nothing to stop is nothing to pause
    out.pause = function () {
        if (out.paused || (out.items.some(going) === false)) {
            return;
        }
        out.paused = true;
        paused_keep(ctx);
        const item = out.items.find(v => (v.phase === 'copying') || (v.phase === 'retrying'));
        if (item === undefined) {
            return;
        }
        if (item.wake !== undefined) {
            item.wake();
        }
        if (item.abort !== undefined) {
            item.abort();
        }
    };
    out.resume = function () {
        if (out.paused === false) {
            return;
        }
        out.paused = false;
        paused_keep(ctx);
        const item = out.items.find(v => v.phase === 'paused');
        if ((item !== undefined) && (item.wake !== undefined)) {
            item.wake();
        }
        queue_run(out, ctx);
    };
    if (ctx.store !== undefined) {
        queue_restore(out, ctx);
    }
    return out;
}

// The queue as it was when the host stopped: every copy in its place, what is over too. What was
// to come goes on by itself, the one under way first, from where its disk says it stands, as
// after a dropped link; paused, it stays so. A copy whose file is not what it should be is left
// out, and said: no word of a file stops the host from starting.
function queue_restore(queue, ctx)
{
    const kept = ctx.store.read();
    for (const record of kept.records) {
        try {
            queue.items.push(item_from_record(record));
        }
        catch (error) {
            ctx.log('transfers_read_error', {file: `${record.id}.json`, reason: error.message});
            ctx.store.record_remove(record.id);
        }
    }
    queue.items.sort((a, b) => a.place - b.place);
    ctx.store.sweep(queue.items.filter(v => v.stood !== undefined).map(v => v.id));
    const left = queue.items.filter(going);
    queue.paused = kept.paused && (left.length > 0);
    if (queue.items.length > 0) {
        ctx.log('transfers_restored', {going: left.length, over: queue.items.length - left.length, paused: queue.paused});
    }
    ctx.weighed = weigh_each(left.filter(v => v.size === null), ctx);
    queue_run(queue, ctx);
}

async function weigh_each(items, ctx)
{
    for (const item of items) {
        try {
            await weigh(item, ctx);
        }
        catch {
            // Its turn weighs it again, and says what is wrong
        }
    }
}

// The copy as it stands now, written down: small, whatever it copies, since a folder's walk is
// in a file of its own (walk_keep), and only where it stands in it is here
function item_keep(item, ctx)
{
    // One cleared off the list meanwhile stays off it
    if ((ctx.store === undefined) || (ctx.queue.items.includes(item) === false)) {
        return;
    }
    if (going(item) === false) {
        ctx.store.record_write(item.id, Object.assign({}, item, {weighing: undefined, piece: null, walk: null}));
        ctx.store.walk_remove(item.id);
        return;
    }
    let walk = null;
    if (item.stood !== undefined) {
        walk = item.stood;
    }
    else if (item.walk !== null) {
        const {done, left, stalled} = (item.walk.at < item.walk.steps.length) ? item.walk.steps[item.walk.at] : {};
        walk = {at: item.walk.at, steps: item.walk.steps.length, bytes_done: item.walk.bytes_done, done, left, stalled};
    }
    ctx.store.record_write(item.id, Object.assign({}, item, {weighing: undefined, stood: undefined, walk, saved_ms: Date.now()}));
}

// A folder's steps, written once they are known, and again when one was split into others
async function walk_keep(item, ctx)
{
    if (ctx.store === undefined) {
        return;
    }
    await ctx.store.walk_write(item.id, item.walk.steps);
    item_keep(item, ctx);
    if ((going(item) === false) || (ctx.queue.items.includes(item) === false)) {
        ctx.store.walk_remove(item.id);
    }
}

function paused_keep(ctx)
{
    if (ctx.store !== undefined) {
        ctx.store.paused_write(ctx.queue.paused);
    }
}

function item_forget(item, ctx)
{
    if (ctx.store !== undefined) {
        ctx.store.record_remove(item.id);
    }
}

// A copy from what was written down of it (item_keep), to go on with; throws where it is not
// that. A folder's walk is not read yet: `stood` says where it was in it, and its turn reads it
// (walk_restore).
function item_from_record(record)
{
    if ((shape_fits(RECORD.from, record.from) === false) || (shape_fits(RECORD.to, record.to) === false)) {
        throw new Error('it says no file or folder to copy, or nowhere to copy it');
    }
    const out = item_make(record.from, record.to);
    for (const key of Object.keys(out).filter(v => record[v] !== undefined)) {
        // A field of one word or number, or none, needs no line of its own in RECORD
        const fit = (RECORD[key] === undefined) ? ['text?', 'number?', 'flag'].some(v => shape_fits(v, record[key])) : shape_fits(RECORD[key], record[key]);
        if (fit === false) {
            throw new Error(`its ${key} is not what a copy has there`);
        }
        out[key] = record[key];
    }
    if (PHASES.includes(out.phase) === false) {
        throw new Error('its phase is none a copy has');
    }
    if (going(out) === false) {
        return out;
    }

    // While the host was away it did not run: that time is not its own
    if ((out.began_ms !== null) && (out.paused_at === null) && Number.isFinite(record.saved_ms)) {
        out.paused_ms += Math.max(0, Date.now() - record.saved_ms);
    }

    // One that asks asks still
    if (out.phase !== 'asks') {
        out.phase = 'waiting';
        out.said = '';
    }
    out.wait_s = 0;
    if (out.walk !== null) {
        out.stood = out.walk;
        out.walk = null;
    }
    if ((out.size !== null) && (out.kind !== 'box') && ((out.kind === 'dir') ? (out.stood === undefined) : (out.piece === null))) {
        item_unweigh(out);
    }
    return out;
}

// Weighed no more: its turn weighs it again and copies it from its start
function item_unweigh(item)
{
    const fresh = item_make(item.from, item.to);
    for (const key of ['kind', 'size', 'received', 'files', 'files_done', 'left', 'kept', 'piece', 'walk']) {
        item[key] = fresh[key];
    }
    delete item.stood;
}

// The folder's steps as they were written down, and the copy where it stood in them: true when
// it goes on from there. The file is held to what a walk from the disk itself is (line_refusal);
// one that is not there, or not what it should be, is dropped, and the folder is walked again.
async function walk_restore(item, ctx)
{
    const {at, steps: count, bytes_done, done, left, stalled} = item.stood;
    try {
        const steps = [];
        for await (const line of ctx.store.walk_lines(item.id)) {
            steps.push(step_from_line(item, line));
        }
        if ((steps.length !== count) || (at > count)) {
            throw new Error(`it has ${steps.length} steps, and the copy was at ${at} of ${count}`);
        }
        if (at < count) {
            Object.assign(steps[at], (done === undefined) ? {} : {done}, {left, stalled});
        }
        item.walk = {steps, at, bytes_done};
        delete item.stood;
        return true;
    }
    catch (error) {
        ctx.log('transfer_walk_error', {id: item.id, reason: error.message, then: 'the folder is walked again, and copied from its start'});
        item_unweigh(item);
        return false;
    }
}

// One step of a kept walk, made anew from what its line says; throws at a path that is not under
// the folder, and at whatever else no step has
function step_from_line(item, line)
{
    function name_checked(name) {
        const refusal = line_refusal(item, {type: 'file', path: name});
        if (refusal !== null) {
            throw new Error(refusal);
        }
        return name;
    }

    function file_checked(file) {
        if (shape_fits(STEP.file, file) === false) {
            throw new Error('a step names what is no file');
        }
        return {path: name_checked(file.path), size: file.size, mode: file.mode, mtime_ms: file.mtime_ms};
    }

    if (line.kind === 'root') {
        return {kind: 'root'};
    }
    if ((line.kind === 'file') && shape_fits(STEP.file, line.file)) {
        return {kind: 'file', file: file_checked(line.file)};
    }
    if ((line.kind === 'dirs') && shape_fits(STEP.names, line.names)) {
        return {kind: 'dirs', names: line.names.map(v => name_checked(v)), done: 0};
    }
    if ((line.kind === 'tar') && Array.isArray(line.files) && shape_fits(STEP.names, line.dirs)) {
        const files = line.files.map(v => file_checked(v));
        return {kind: 'tar', files, dirs: line.dirs.map(v => name_checked(v)), bytes: files.reduce((sum, v) => sum + v.size, 0)};
    }
    if ((line.kind === 'links') && shape_fits(STEP.links, line.links)) {
        return {kind: 'links', links: line.links.map(v => ({path: name_checked(v.path), target: v.target})), done: 0};
    }
    if ((line.kind === 'modes') && shape_fits(STEP.dirs, line.dirs) && shape_fits('number', line.own)) {
        return {kind: 'modes', dirs: line.dirs.map(v => ({path: name_checked(v.path), mode: v.mode})), own: line.own, done: 0};
    }
    throw new Error('a step is of no kind there is');
}

// Whether a value is of a shape: 'text', 'number' (never below zero) or 'flag', with `?` null or
// nothing at all as well; [shape] a list of them; an object, one with at least those fields;
// shape_or_null(shape) that shape or null
function shape_fits(shape, value)
{
    if (Array.isArray(shape)) {
        return Array.isArray(value) && value.every(v => shape_fits(shape[0], v));
    }
    if (shape.or_null !== undefined) {
        return (value === null) || shape_fits(shape.or_null, value);
    }
    if (typeof shape === 'object') {
        return (value !== null) && (typeof value === 'object') && Object.keys(shape).every(v => shape_fits(shape[v], value[v]));
    }
    if ((value === null) || (value === undefined)) {
        return shape.endsWith('?');
    }
    const kind = shape.replace('?', '');
    if (kind === 'number') {
        return Number.isFinite(value) && (value >= 0);
    }
    return typeof value === ((kind === 'text') ? 'string' : 'boolean');
}

function shape_or_null(shape)
{
    return {or_null: shape};
}

// Still to come: waiting its turn or an answer, under way, or paused halfway
function going(item)
{
    return ['waiting', 'asks', 'copying', 'retrying', 'paused'].includes(item.phase);
}

// One copy as the queue keeps it, before it starts. For a folder, size and received count the
// bytes of all its files, files and files_done its files, and left what was not copied.
function item_make(from, to)
{
    const from_path = path.posix.normalize(String(from.path)).replace(/(.)\/+$/, '$1');
    const id = crypto.randomBytes(8).toString('hex');
    return {
        id,
        // Its place in the line, the first asked for the lowest
        place: 0,
        from: Object.assign({disk: String(from.disk), path: from_path}, (from.box === true) ? {box: true} : {}),
        to: Object.assign({disk: String(to.disk), dir: String(to.dir)}, (to.name === undefined) ? {} : {name: String(to.name)}, (to.box === undefined) ? {} : {box: to.box}),
        name: (to.name === undefined) ? path.posix.basename(from_path) : String(to.name),
        kind: null,
        size: null,
        received: 0,
        files: null,
        files_done: 0,
        left: {links: 0, others: 0, unread: 0, room: 0, names: []},
        // Whether a file that is there already stays as it is, and how many did
        keep: false,
        kept: 0,
        // What was asked for together with it, one question for all; what that says of the room, null
        // while there is none: {copies, bytes_free, inodes_free, bytes, files, fit_bytes, fit_files,
        // fits, looked_ms}, copies how many it is about, fits once there is room for all of it after
        // all; and whether it was answered, so that only what fits goes
        batch: id,
        short: null,
        fit: false,
        // Whether it has every mode as it was, and all of it or none; and the folders of it that go
        // another way
        exact: false,
        without: [],
        began_at: null,
        // When something of it last moved, a byte, a link, a folder, or its try began; and which
        // of the two disks is to move next
        moved_at: null,
        waits_for: from.disk,
        began_ms: null,
        ended_ms: null,
        // How long it stood paused, so its rate counts the time it ran
        paused_ms: 0,
        paused_at: null,
        // The speed at each point of the way, for the page's graph: [{x, y}], x 0 to 1, y bytes a second
        samples: [],
        // What is on its way now: {label, size, done}, a file of a folder or a tar of its small ones
        now: null,
        phase: 'waiting',
        said: '',
        wait_s: 0,
        path: null,
        // How its bytes go, 'straight' or 'serviceman', and why not straight; null before the first
        way: null,
        way_why: '',
        cancelled: false,
        // The file on its way: {from_path, dir, name, path, id, size, mode, received,
        // finish_sent_at}; dir and path as the disk it is written through is told them
        piece: null,
        // A folder's walk, and the step it has reached: {steps, at, bytes_done}
        walk: null,
    };
}

async function queue_run(queue, ctx)
{
    if (queue.running) {
        return;
    }
    queue.running = true;
    try {
        for (;;) {
            // Paused, no other copy starts; Resume runs the queue again. One that had begun
            // before the host started again takes its turn, to stand paused where it was.
            const item = queue.items.find(v => (v.phase === 'waiting') && ((queue.paused === false) || (v.began_ms !== null)));
            if (item === undefined) {
                break;
            }
            const sampler_stop = sampler_start(item);
            try {
                await transfer_run(item, ctx);
            }
            finally {
                sampler_stop();
                item.ended_ms = (item.phase === 'asks') ? null : Date.now();
                item_keep(item, ctx);
            }
            if (item.phase === 'asks') {
                continue;
            }

            // A folder's walk is many names, and nobody asks for them once it is over
            item.walk = null;
            ctx.straight.delete(item.id);
        }
    }
    finally {
        queue.running = false;
    }
}

// One file or one folder, from where it stood: a try that fails waits and goes on from there
async function transfer_run(item, ctx)
{
    const disk_of = ctx.disk_of;
    const log = ctx.log;
    item.phase = 'copying';
    if (item.began_ms === null) {
        item.began_ms = Date.now();
        log('transfer_begin', {id: item.id, from: item.from.disk, path: item.from.path, to: item.to.disk, dir: item.to.dir});
    }
    else if (ctx.queue.paused === false) {
        log('transfer_continued', {id: item.id, from: item.from.disk, path: item.from.path, to: item.to.disk, dir: item.to.dir, bytes: item.received});
    }
    item_keep(item, ctx);
    let failures = 0;
    let looked = false;
    // A step that went somewhere: the next failure waits a second again
    function progressed() {
        failures = 0;
        item.moved_at = Date.now();
        item.waits_for = item.to.disk;
    }
    while (item.cancelled === false) {
        try {
            await pause_wait(item, ctx);
            if (item.cancelled) {
                break;
            }
            item.moved_at = Date.now();
            await weigh(item, ctx);
            item.waits_for = item.to.disk;
            if ((looked === false) && (item.received === 0)) {
                if (await batch_asks(item, ctx)) {
                    item.began_ms = null;
                    return;
                }

                // Left out for want of room, or given up meanwhile
                if ((item.phase === 'error') || item.cancelled) {
                    break;
                }
                item.phase = 'copying';
                looked = true;
            }
            const from = disk_or_throw(disk_of, item.from.disk);
            const to = disk_or_throw(disk_of, item.to.disk);
            if (item.kind === 'box') {
                await box_copy(item, from, to, ctx, progressed);
            }
            else if (item.kind === 'dir') {
                await folder_copy(item, from, to, disk_kept(disk_of, item, folder_of(item)), ctx, progressed);
            }
            else if (item.kept === 1) {
                item.path = item.piece.path;
            }
            else {
                const landed = await piece_copy(item, item.piece, from, to, ctx, function () {
                    item.received = Math.min(item.piece.size, item.piece.received + piece_flowing(item.piece));
                    item.now = {label: item.name, size: item.piece.size, done: item.received};
                    if (item.began_at === null) {
                        item.began_at = item.received;
                    }
                    progressed();
                });
                item.path = (landed === null) ? null : landed.path;
            }
            if (item.cancelled) {
                break;
            }
            item.phase = 'ok';
            item.said = left_said(item);
            log('transfer_end_ok', (item.kind === 'dir') ? {id: item.id, path: item.path, files: item.files_done, bytes: item.received, left: left_count(item)} : {id: item.id, path: item.path, bytes: item.size});
            return;
        }
        catch (error) {
            if (item.cancelled) {
                break;
            }
            // Cut by Pause: it waits at the top, then goes on from where it stood
            if (ctx.queue.paused) {
                continue;
            }
            if ((error.lasting === true) || RE_LASTING.test(error.message)) {
                item.phase = 'error';
                item.said = error.message;
                log('transfer_end_error', {id: item.id, reason: error.message});
                return;
            }
            failures++;
            item.phase = 'retrying';
            item.said = error.message;
            await wait_out(item, Math.min(RETRY_MAX_S, 2**(failures - 1)));
            if (item.cancelled === false) {
                item.phase = 'copying';
            }
            // A pause that cut the wait short starts the next try from one second again
            if (ctx.queue.paused) {
                failures = 0;
            }
        }
        finally {
            straight_close(item, ctx);
        }
    }
    if ((item.phase === 'ok') || (item.phase === 'error')) {
        return;
    }
    item.phase = 'cancelled';
    if (item.kind === 'dir') {
        item.said = `${item.files_done} of ${item.files} ${plural(item.files, 'file', 'files')} landed`;
    }
    log('transfer_cancelled', {id: item.id});
    // What came of the file on its way goes: a part of a file is nobody's file. It is asked of
    // the disk the part was written through, and stays when that disk is away.
    if (item.piece === null) {
        return;
    }
    let to;
    try {
        to = (item.kind === 'dir') ? disk_kept(disk_of, item, folder_of(item)) : disk_or_throw(disk_of, item.to.disk);
    }
    catch {
        return;
    }
    to.part_remove(item.piece.dir, item.piece.name, item.piece.id).catch(function () {});
}

// Whether this copy, and all that was asked for with it, waits for an answer: together they do not
// fit where they go. One look at a time, however many ask.
function batch_asks(item, ctx)
{
    if (ctx.looks.has(item.batch) === false) {
        ctx.looks.set(item.batch, batch_look(item, ctx).finally(() => ctx.looks.delete(item.batch)));
    }
    return ctx.looks.get(item.batch);
}

async function batch_look(item, ctx)
{
    // What stands in for something else exactly is held against the room by whoever asks for it
    if (item.exact || (item.from.box === true)) {
        return false;
    }
    const batch = ctx.queue.items.filter(v => (v === item) || ((v.batch === item.batch) && ['waiting', 'asks'].includes(v.phase) && (v.began_ms === null)));
    for (const one of batch) {
        // One that cannot be weighed says why on its turn
        await weigh(one, ctx).catch(ignore);
    }
    const weighed = batch.filter(v => (v.size !== null) && (v.cancelled === false) && going(v));
    const to = ctx.disk_of(item.to.disk);
    const room = ((to === null) || (weighed.length === 0)) ? null : await room_left(item, to, ctx);
    if (room === null) {
        return false;
    }
    const before = weighed.find(v => (v.phase === 'asks'));
    if ((before !== undefined) && (before.short.bytes_free === room.bytes_free) && (before.short.inodes_free === room.inodes_free) && (before.short.copies === weighed.length)) {
        // Nothing changed since: the same answer, without a look at each file
        return true;
    }
    let found = transfer_fit(weighed, room, ctx.block_bytes, () => null);
    if (found.left.size > 0) {
        // What is there already is read only now: a folder of many files takes a while
        found = transfer_fit(weighed, room, ctx.block_bytes, await sizes_there(weighed, to, ctx));
    }
    if ((found.left.size === 0) && (before === undefined)) {
        return false;
    }
    if (weighed.every(v => v.fit)) {
        for (const one of weighed) {
            const files = transfer_fit.trim(one, found.left);
            if (files === null) {
                Object.assign(one, {phase: 'error', said: NO_ROOM, ended_ms: Date.now()});
                item_keep(one, ctx);
                continue;
            }
            for (const file of files) {
                left_named(one, 'room', file.path, NO_ROOM);
            }
            if (files.length > 0) {
                await walk_keep(one, ctx);
            }
        }
        ctx.log('transfer_fits', {id: item.id, to: item.to.disk, files: found.fit_files, bytes: found.fit_bytes, left: found.left.size});
        return false;
    }
    const short = Object.assign({}, found, room, {left: undefined, copies: weighed.length, fits: (found.left.size === 0), looked_ms: Date.now()});
    for (const one of weighed) {
        Object.assign(one, {phase: 'asks', short, said: `not room enough on ${item.to.disk}`});
        item_keep(one, ctx);
    }
    if (before === undefined) {
        ctx.log('transfer_asks', {id: item.id, to: item.to.disk, dir: item.to.dir, files: found.files, bytes: found.bytes, free: room.bytes_free});
    }
    return true;
}

// The room there is where a copy goes, less what those before it in line still bring to the same
// file system: {bytes_free, inodes_free}, null where the disk cannot say
async function room_left(item, to, ctx)
{
    if (to.room === undefined) {
        return null;
    }
    let room;
    try {
        room = await to.room(item.to.dir, {dev: true});
    }
    catch {
        return null;
    }
    let {bytes_free, inodes_free} = room;
    for (const one of ctx.queue.items.filter(v => going(v) && (v.phase !== 'asks') && (v.batch !== item.batch) && (v.place < item.place) && (v.to.disk === item.to.disk) && (v.size !== null))) {
        const there = await to.room(one.to.dir, {dev: true}).catch(() => null);
        if ((there !== null) && (there.dev === room.dev)) {
            bytes_free = Math.max(0, bytes_free - (one.size - one.received));
            inodes_free = (inodes_free === null) ? null : Math.max(0, inodes_free - (((one.files === null) ? 1 : one.files) - one.files_done));
        }
    }
    return {bytes_free, inodes_free};
}

// How big what stands now where the files of some copies go: (item, file) -> its size, null for none
async function sizes_there(items, to, ctx)
{
    const names = new Map();
    for (const item of items.filter(v => (v.keep === false))) {
        if (item.kind === 'dir') {
            names.set(item, await names_there(item, to, ctx));
            continue;
        }
        const stat = await stat_there(item, to);
        names.set(item, new Map((stat === null) ? [] : [[item.piece.path, stat]]));
    }
    return function (item, file) {
        const found = names.has(item) ? names.get(item).get(file.path) : undefined;
        return ((found === undefined) || (found.kind !== 'file')) ? null : found.size;
    };
}

// A folder copied into itself would never end, and / has no name to land under
function folder_check(item)
{
    if (item.name === '/') {
        throw new Error('a whole disk is not copied into itself');
    }
    const dir = path.posix.normalize(item.to.dir);
    if ((item.from.disk === item.to.disk) && ((dir === item.from.path) || dir.startsWith(`${item.from.path}/`))) {
        throw new Error('a folder is not copied into itself');
    }
}

// One file, part after part, from where the disk it goes to says it stands; null when the
// copy was given up on the way
async function piece_copy(item, piece, from, to, ctx, moved)
{
    piece.received = (await to.part_stat(piece.dir, piece.name, piece.id)).received;
    moved();
    if (await finished_already(piece, to)) {
        moved();
        return {path: piece.path};
    }
    while ((piece.received < piece.size) && (item.cancelled === false)) {
        item_keep(item, ctx);
        paused_throw(ctx.queue);
        const start = piece.received;
        const last = Math.min(piece.size, start + ctx.part_bytes) - 1;
        if ((piece.broke !== true) && await piece_straight(item, piece, last, from, to, ctx, moved)) {
            continue;
        }
        const source = from.read(piece.from_path, {start, end: last});
        // What the part has carried so far counts as it goes, so a big file's copy moves
        // smoothly and not a part at a time; a part that fails is read again from the disk's
        // word
        piece.flowing = 0;
        const watch = stall_watch(item, ctx, {step: 'part', path: piece.from_path}, function (error) {
            counted.destroy(error);
        });
        const counted = bytes_counted(source, watch, function (chunk) {
            piece.flowing += chunk.length;
            moved();
        });

        // Cancel and Pause end the part on its way at once, rather than when its link gives up
        item.abort = function () {
            counted.destroy(new Error('the copy was stopped'));
        };
        let carried = 0;
        try {
            piece.received = (await to.part_write(piece.dir, piece.name, piece.id, piece.received, counted, watch.taken)).received;
            carried = piece.flowing;
        }
        finally {
            watch.stop();
            counted.destroy();
            piece.flowing = 0;
            piece.broke = false;
            delete item.abort;
        }
        moved();
        // A part whose read ended with no error, short of its last byte, ended where the file
        // ends: bytes that have not come yet keep a read open until the stall cuts it, and a
        // link that drops fails it. Asked again, the next part would start where the file ends
        // and bring nothing, at once and for ever: a log cut while it was copied kept three
        // processes busy, and every copy behind it waiting. So the copy ends here, for good
        // (RE_LASTING), whatever the file holds now: what is in came from the file as it was,
        // and the rest would come from another, a file that looks whole and is not. Its part
        // stays a part, as a failed copy's does, and nothing lands under its name; a folder
        // leaves the file out and says so.
        if (start + carried <= last) {
            throw shorter_error(piece, start + carried);
        }
    }
    if (item.cancelled) {
        return null;
    }
    piece.finish_sent_at = Date.now();
    item_keep(item, ctx);
    return await to.part_finish(piece.dir, piece.name, piece.id, piece.size, piece.mode, piece.mtime_ms);
}

// What a copy carries, before it goes: a file's size, a folder's walk on the disk it comes
// from, and the steps that copy it. Once, however many ask: the copy's turn joins a weighing
// under way; one that failed is tried again on its turn, and fails the copy there.
function weigh(item, ctx)
{
    if (item.weighing === undefined) {
        item.weighing = weigh_run(item, ctx).finally(function () {
            delete item.weighing;
        });
    }
    return item.weighing;
}

async function weigh_run(item, ctx)
{
    if (item.cancelled || ((item.size !== null) && ((item.stood === undefined) || await walk_restore(item, ctx)))) {
        return;
    }
    const from = disk_or_throw(ctx.disk_of, item.from.disk);
    const to = disk_or_throw(ctx.disk_of, item.to.disk);
    if (item.from.box === true) {
        item.size = await from.box_size(item.from.path);
        item.kind = 'box';
        item_keep(item, ctx);
        return;
    }
    const stat = await from.stat(item.from.path);
    if (stat.kind !== 'dir') {
        item.kept = (item.keep && (await stat_there(item, to) !== null)) ? 1 : 0;
        item.piece = {from_path: item.from.path, dir: item.to.dir, name: item.name, path: path.posix.join(item.to.dir, item.name), id: item.id, size: stat.size, mode: stat.mode, mtime_ms: date_of(stat), received: 0, finish_sent_at: null};
        item.kind = stat.kind;
        item.size = (item.kept === 1) ? 0 : stat.size;
        item_keep(item, ctx);
        return;
    }
    folder_check(item);
    // A disk that cannot be kept within the folder says so before the folder is walked
    disk_kept(ctx.disk_of, item, folder_of(item));
    item.kind = 'dir';
    const walk = await walk_read(item, from, item.from.path, ctx);
    if (item.without.length > 0) {
        walk_without(walk, item.without);
    }
    if (item.exact && (walk.unread.length > 0)) {
        throw unread_error(item, walk.unread[0].path, walk.unread[0].error);
    }
    if (item.keep) {
        const names = await names_there(item, to, ctx);
        item.kept = walk.files.filter(v => names.has(v.path)).length;
        walk.files = walk.files.filter(v => (names.has(v.path) === false));
        walk.links = walk.links.filter(v => (names.has(v.path) === false));
    }
    item.walk = {steps: steps_of(item, walk, from, to, ctx), at: 0, bytes_done: 0};
    if (item.exact) {
        // Last, once nothing more is written under them, and the deepest first
        const dirs = walk.modes.slice().sort((a, b) => (b.path.split('/').length - a.path.split('/').length));
        item.walk.steps.push({kind: 'modes', dirs, own: stat.mode, done: 0});
    }
    item.files = walk.files.length;
    item.left.others = walk.others.length;
    for (const unread of walk.unread) {
        left_add(item, unread.path, unread.error);
    }
    if (item.walk.steps.some(v => v.kind === 'links') === false) {
        item.left.links = walk.links.length;
    }
    item.size = walk.files.reduce((sum, v) => sum + v.size, 0);
    await walk_keep(item, ctx);
}

// What of a copy is there already, read before it is asked for. from is {disk, dir, names}, names
// of one folder, each to be a copy of its own, and to is {disk, dir}. {files, there, newer, same,
// taken, names}: files is how many files would go, null when a folder is among them that has
// nothing of its name there, which is not walked to be counted; there how many of them find their
// place taken, newer of these written later there than here, and same of one size and one date.
// taken are the names asked about whose own place is, by a file, or by a folder for a file: with
// these left out, nothing is copied for them. names are the first THERE_NAMED of the files, the
// newer ones there first and the same ones last, each {path, kind, size, mtime_ms, from,
// standing} as it is there: size and date null for what is no file; from its {size, mtime_ms}
// here, null for a folder whose name is a file's there, one of the files as it is counted; and
// standing, newer, same or other (there_standing).
async function there_read(from, to, ctx)
{
    const from_disk = disk_or_throw(ctx.disk_of, from.disk);
    const to_disk = disk_or_throw(ctx.disk_of, to.disk);
    const [here, there] = await Promise.all([from_disk.list(from.dir), items_there(to_disk, to.dir)]);
    const asked = new Set(from.names);
    const found = {newer: [], other: [], same: []};
    const names_taken = [];
    let files = 0;
    for (const item of here.items.filter(v => asked.has(v.name))) {
        const taken = there.get(item.name);
        if ((item.kind === 'dir') && (taken === undefined)) {
            files = null;
            continue;
        }
        if ((item.kind === 'dir') && (taken.kind === 'dir')) {
            const copy = item_make({disk: from.disk, path: path.posix.join(from.dir, item.name)}, to);
            const [walk, names] = await Promise.all([walk_read(copy, from_disk, copy.from.path, ctx), names_there(copy, to_disk, ctx)]);
            files = (files === null) ? null : files + walk.files.length;
            for (const file of walk.files.filter(v => names.has(v.path))) {
                there_add(found, `${item.name}/${file.path}`, names.get(file.path), file);
            }
            continue;
        }
        files = (files === null) ? null : files + 1;
        if (taken !== undefined) {
            names_taken.push(item.name);
            there_add(found, item.name, taken, item);
        }
    }
    const all = found.newer.concat(found.other, found.same);
    return {files, there: all.length, newer: found.newer.length, same: found.same.length, taken: names_taken, names: all.slice(0, THERE_NAMED)};
}

// One name whose place is taken: how it is there and how it is here, among those it stands with
function there_add(found, name, taken, item)
{
    const file = (taken.kind === 'file');
    const said = {
        path: name,
        kind: taken.kind,
        size: file ? taken.size : null,
        mtime_ms: file ? date_of(taken) : null,
        from: (item.kind === 'dir') ? null : {size: item.size, mtime_ms: date_of(item)},
    };
    said.standing = there_standing(said);
    found[said.standing].push(said);
}

// How a file that is there stands to the one that would be written over it: 'newer' than it,
// the 'same' by size and date, or 'other': an older file, what is no file, or one with no date
function there_standing(said)
{
    if ((said.mtime_ms === null) || (said.from === null) || (said.from.mtime_ms === null)) {
        return 'other';
    }
    const later_ms = said.mtime_ms - said.from.mtime_ms;
    if ((said.size === said.from.size) && (Math.abs(later_ms) < SAME_DATE_MS)) {
        return 'same';
    }
    return (later_ms >= SAME_DATE_MS) ? 'newer' : 'other';
}

// The names of a folder copied into, as its disk lists them, {name, kind, size, mtime_ms} by
// name; none while the folder is not made yet
async function items_there(disk, dir)
{
    try {
        const listed = await disk.list(dir);
        return new Map(listed.items.map(v => [v.name, v]));
    }
    catch (error) {
        if (RE_NOT_THERE.test(error.message)) {
            return new Map();
        }
        throw error;
    }
}

// What stands on the disk copied to where the copy puts its file or its folder; null for nothing
async function stat_there(item, disk)
{
    try {
        return await disk.stat(folder_of(item));
    }
    catch (error) {
        if (RE_NOT_THERE.test(error.message)) {
            return null;
        }
        throw error;
    }
}

// Every name under the folder the copy makes, as that disk has it now: {kind, size, mtime_ms} by
// its path; none where no such folder is there
async function names_there(item, disk, ctx)
{
    const out = new Map();
    const stat = await stat_there(item, disk);
    if ((stat === null) || (stat.kind !== 'dir')) {
        return out;
    }

    // Walked as a copy from there would be, so a walk that is refused names that disk
    const walk = await walk_read(item_make({disk: item.to.disk, path: item.name}, item.to), disk, folder_of(item), ctx);
    for (const [kind, names] of [['dir', walk.dirs], ['other', walk.others], ['link', walk.links.map(v => v.path)]]) {
        for (const name of names) {
            out.set(name, {kind, size: null, mtime_ms: null});
        }
    }
    for (const file of walk.files) {
        out.set(file.path, {kind: 'file', size: file.size, mtime_ms: file.mtime_ms});
    }
    return out;
}

// When a file was written, as its disk says it, and null where the disk does not; before 1970 is
// the start of 1970, as in a tar
function date_of(file)
{
    return Number.isFinite(file.mtime_ms) ? Math.max(0, file.mtime_ms) : null;
}

// A folder, step after step, from the step it reached: the folder itself, the tars of small
// files, the big files one by one, and the links. Its folders and files are written through
// `kept`, the disk kept within the folder the copy makes, each path told from that folder
// (kept_path): a name that leads out of it ends the copy (outside_error). The folder itself is
// made through the disk kept within the folder copied into, so a link under the folder's own
// name, one a copy before may have made, is not followed out of there either.
async function folder_copy(item, from, to, kept, ctx, progressed)
{
    const root = folder_of(item);
    const walk = item.walk;
    while ((walk.at < walk.steps.length) && (item.cancelled === false)) {
        paused_throw(ctx.queue);
        const step = walk.steps[walk.at];
        if (step.kind === 'root') {
            try {
                await disk_kept(ctx.disk_of, item, (item.to.dir === '') ? '.' : item.to.dir).mkdir(kept_path(item.name));
            }
            catch (error) {
                throw outside_error(item, '', error);
            }
        }
        else if (step.kind === 'dirs') {
            await many_make(item, step, v => step.names.slice(v, v + MADE_AT_ONCE), ctx, progressed, async function (names) {
                item.now = {label: `${item.name}/${names[0]}/`, size: step.names.length, done: step.done, unit: 'folder'};
                await folders_make(item, names, kept);
            });
        }
        else if (step.kind === 'tar') {
            try {
                await tar_copy(item, step, from, kept, ctx, progressed);
            }
            catch (error) {
                // A tar cut by Pause goes again whole: the files it had landed are written over.
                // So does one that stood still the first time: the link stood, not its files.
                // One that stood on its straight way goes through here next, and is not counted.
                if (ctx.queue.paused || ((error.stalled === true) && (step.stalled !== true))) {
                    step.stalled = (error.stalled === true) && (error.straight !== true);
                    item.received = walk.bytes_done;
                    throw error;
                }
                // A tar that failed goes file by file the next time: a file that cannot be
                // read is then left out alone, and the others still land
                const alone = step.files.map(v => ({kind: 'file', file: v}));
                if (step.dirs.length > 0) {
                    alone.push({kind: 'dirs', names: step.dirs, done: 0});
                }
                walk.steps.splice(walk.at, 1, ...alone);
                await walk_keep(item, ctx);
                item.received = walk.bytes_done;
                // A name of the tar that leads out of the folder ends the copy, as a file's does
                throw outside_error(item, null, error);
            }
        }
        else if (step.kind === 'file') {
            if (await file_step(item, step, from, kept, ctx, progressed) === false) {
                break;
            }
        }
        else if (step.kind === 'links') {
            await many_make(item, step, v => links_together(step.links, v), ctx, progressed, async function (links) {
                item.now = {label: `${item.name}/${links[0].path}`, size: step.links.length, done: step.done, unit: 'link'};
                await links_make(item, links, to, kept);
            });
        }
        else if (step.kind === 'modes') {
            await many_make(item, step, v => step.dirs.slice(v, v + MADE_AT_ONCE), ctx, progressed, async function (dirs) {
                item.now = {label: `${item.name}/${dirs[0].path}/`, size: step.dirs.length, done: step.done, unit: 'folder'};
                await kept.dir_modes(dirs.map(v => ({path: kept_path(v.path), mode: v.mode})));
            });
            await kept.dir_modes([{path: kept_path(''), mode: step.own}]);
        }
        walk.at++;
        walk.bytes_done += step_bytes(step);
        item.files_done += step_files(step);
        item.received = walk.bytes_done;
        progressed();
        item_keep(item, ctx);
    }
    item.path = root;
}

// A step of many small things, folders or links, MADE_AT_ONCE of them at a time: next(done) gives
// the ones that go together after the first `done`, and make(some) asks the disk for them, and
// says on the line under the copy which one it is at. When one fails, so does the step, and the
// next try begins with the same ones: to make what is there already costs nothing. Pause and
// Cancel stop it before the next ones.
async function many_make(item, step, next, ctx, progressed, make)
{
    let some = next(step.done);
    while ((some.length > 0) && (item.cancelled === false)) {
        paused_throw(ctx.queue);
        await make(some);
        step.done += some.length;
        item.now.done = step.done;
        progressed();
        some = next(step.done);
    }
}

async function folders_make(item, names, kept)
{
    await Promise.all(names.map(async function (name) {
        try {
            await kept.mkdir(kept_path(name));
        }
        catch (error) {
            throw outside_error(item, name, error);
        }
    }));
}

// The links that go together after the first `at`: none of them stands under another. A true walk
// stops at a link and names nothing under it; one that does is not to be trusted, and that link
// has to be there before the disk can see that the next leads through it, and refuse it.
function links_together(links, at)
{
    const paths = new Set();
    const out = [];
    for (const link of links.slice(at, at + MADE_AT_ONCE)) {
        const parts = link.path.split('/');
        for (let i = 1; i < parts.length; ++i) {
            if (paths.has(parts.slice(0, i).join('/'))) {
                return out;
            }
        }
        paths.add(link.path);
        out.push(link);
    }
    return out;
}

// A link is made as itself and never followed, so what is held to the folder is where it stands:
// its own folder, made through the kept disk first, once for the links that stand in it. The link
// is then asked of the disk itself: kept within the folder, it would refuse a link that is there
// already and points out of it, as a link may. No link is asked for before every folder is made:
// a folder on its way while a link is made could be made through that link, outside the copy.
//
// One that fails is looked at once all have answered: none is still on its way when they are
// asked for again, and one left out for good is counted once.
async function links_make(item, links, to, kept)
{
    const root = folder_of(item);
    const dirs = Array.from(new Set(links.map(v => path.posix.dirname(v.path))));
    const folders = await Promise.allSettled(dirs.map(v => kept.mkdir(kept_path(v))));
    const tries = await Promise.allSettled(links.map(function (link) {
        const folder = folders[dirs.indexOf(path.posix.dirname(link.path))];
        return (folder.status === 'rejected') ? Promise.reject(folder.reason) : to.link_create(`${root}/${link.path}`, link.target);
    }));
    const left = [];
    for (let i = 0; i < links.length; ++i) {
        if (tries[i].status === 'fulfilled') {
            continue;
        }
        const error = tries[i].reason;
        const refusal = outside_error(item, links[i].path, error);
        if ((refusal.lasting === true) || (RE_LASTING.test(error.message) === false)) {
            throw refusal;
        }
        if (item.exact) {
            throw unread_error(item, links[i].path, error.message);
        }
        left.push({path: links[i].path, said: error.message});
    }
    for (const link of left) {
        left_add(item, link.path, link.said);
    }
}

// One big file of a folder, in parts, through the disk kept within the folder. One that cannot
// be read is left out, and the folder goes on; one that leads out of the folder ends the copy;
// false when the copy was given up on the way.
async function file_step(item, step, from, kept, ctx, progressed)
{
    const walk = item.walk;
    const file = step.file;
    if ((item.piece === null) || (item.piece.from_path !== path.posix.join(item.from.path, file.path))) {
        item.piece = {
            from_path: path.posix.join(item.from.path, file.path),
            dir: kept_path(path.posix.dirname(file.path)),
            name: path.posix.basename(file.path),
            path: kept_path(file.path),
            id: `${item.id}f${walk.at}`,
            size: file.size,
            mode: file.mode,
            mtime_ms: file.mtime_ms,
            received: 0,
            finish_sent_at: null,
        };
    }
    try {
        const landed = await piece_copy(item, item.piece, from, kept, ctx, function () {
            const done = Math.min(item.piece.size, item.piece.received + piece_flowing(item.piece));
            item.received = walk.bytes_done + done;
            item.now = {label: `${item.name}/${file.path}`, size: item.piece.size, done};
            progressed();
        });
        if (landed === null) {
            return false;
        }
    }
    catch (error) {
        const refusal = outside_error(item, file.path, error);
        if ((refusal.lasting === true) || (RE_LASTING.test(error.message) === false)) {
            throw refusal;
        }
        if (item.exact) {
            throw unread_error(item, file.path, error.message);
        }
        left_add(item, file.path, error.message);
        step.left = true;
    }
    item.piece = null;
    return true;
}

// A folder a container writes, or a docker volume, as one tar read and written as root by docker on
// the two machines: straight from the one to the other where they reach each other, through here
// where not. It is one step, whole or not at all, and a try that failed goes again from its start,
// writing over what it left. The line under the copy names the file on its way.
async function box_copy(item, from, to, ctx, progressed)
{
    const target = {source: item.to.dir, labels: item.to.box.labels};
    const words = {step: 'box', bytes: item.size};
    item.received = 0;
    item.now = null;
    const done = await straight_step(item, from, words, ctx, function (source, heard) {
        return to.box_fetch(Object.assign({box: {source: item.from.path}}, source), target, heard);
    }, function (line) {
        item.received = Math.min(item.size, line.taken);
        now_heard(item, line.now);
    });
    if (done !== null) {
        box_landed(item, done.said);
        progressed();
        return;
    }
    const parser = tar_parser();
    let following = true;
    let carried = 0;
    const watch = stall_watch(item, ctx, words, function (error) {
        counted.destroy(error);
    });
    const counted = bytes_counted(from.box_tar(item.from.path), watch, function (chunk) {
        carried += chunk.length;
        item.received = Math.min(item.size, carried);
        following = following && tar_now(item, parser, chunk);
    });
    item.abort = function () {
        counted.destroy(new Error('the copy was stopped'));
    };
    try {
        box_landed(item, await to.box_write(target, counted, watch.taken));
    }
    finally {
        watch.stop();
        counted.destroy();
        delete item.abort;
    }
    progressed();
}

// It is in: how many files the machine it went to counted, and all of its bytes, whatever du said
function box_landed(item, said)
{
    item.path = item.to.dir;
    item.files = Number.isInteger(said.files) ? said.files : 0;
    item.files_done = item.files;
    item.received = item.size;
}

// Small files of a folder as one tar, read on one disk and written on the other as it comes;
// what it has carried so far counts toward the copy, its headers aside. The tar is of the
// folder itself and is written into the folder the copy makes, through the disk kept within
// it: whatever names the tar carries, they are held under that folder, and none lands beside
// it. The line under the copy names the file on its way and how far that file is, read from the
// tar's own headers as they pass: a tar is files one after another, and the one going is the
// one to show.
async function tar_copy(item, step, from, kept, ctx, progressed)
{
    const walk = item.walk;
    const names = step.files.map(v => v.path).concat(step.dirs);
    item.now = (step.files.length > 0) ? {label: `${item.name}/${step.files[0].path}`, size: step.files[0].size, done: 0} : {label: `${item.name}/${step.dirs[0]}/`, size: null, done: 0};
    if (await tar_straight(item, step, names, from, kept, ctx)) {
        progressed();
        return;
    }
    const source = from.tar(item.from.path, names, {paths: true});
    const parser = tar_parser();
    let following = true;
    let carried = 0;
    const watch = stall_watch(item, ctx, {step: 'tar', files: step.files.length, bytes: step.bytes}, function (error) {
        counted.destroy(error);
    });
    const counted = bytes_counted(source, watch, function (chunk) {
        carried += chunk.length;
        item.received = walk.bytes_done + Math.min(step.bytes, carried);
        following = following && tar_now(item, parser, chunk);
    });
    // Cancel and Pause end the tar at once: the files that were whole stay, the one on its
    // way goes
    item.abort = function () {
        counted.destroy(new Error('the copy was stopped'));
    };
    try {
        tar_landed(step, await kept.write_tar(kept_path(''), counted, watch.taken));
    }
    finally {
        watch.stop();
        counted.destroy();
        delete item.abort;
    }
    progressed();
}

// How many files of a tar are in is the disk's word, when it counts them, and not the list's: fewer
// than went is a tar that failed, and goes file by file. An older agent leaves out the second name
// of a file that has two, and the copy called every name of the folder copied.
function tar_landed(step, said)
{
    if ((said !== undefined) && Number.isInteger(said.files) && (said.files < step.files.length)) {
        throw new Error(`${said.files} of ${step.files.length} ${plural(step.files.length, 'file', 'files')} landed`);
    }
}

// The same tar, fetched straight from the disk it is on: true when it is in, false when it is to
// go through here. The disk that writes it says which file is on its way.
async function tar_straight(item, step, names, from, kept, ctx)
{
    const walk = item.walk;
    const done = await straight_step(item, from, {step: 'tar', files: step.files.length, bytes: step.bytes}, ctx, function (source, heard) {
        const tar = {dir: path_asked(item, source, item.from.path), names, paths: true};
        return kept.tar_fetch(Object.assign({tar}, source), kept_path(''), heard);
    }, function (line) {
        item.received = walk.bytes_done + Math.min(step.bytes, line.taken);
        now_heard(item, line.now);
    });
    if (done === null) {
        return false;
    }
    tar_landed(step, done.said);
    return true;
}

// The file a tar carries now, as the disk that writes it says it
function now_heard(item, now)
{
    if ((now !== null) && (typeof now === 'object') && (typeof now.name === 'string') && Number.isFinite(now.done)) {
        item.now = Number.isFinite(now.size) ? {label: `${item.name}/${now.name}`, size: now.size, done: now.done} : {label: `${item.name}/${now.name}/`, size: null, done: 0};
    }
}

// The bytes of a step on their way from one disk to the other, the watch and `seen(chunk)` told of
// each chunk as it passes. Counted on the way through, never by listening: a listener would set
// the bytes flowing before the disk is there to take them.
//
// Destroyed with an error, it ends the step at both ends: the stream the bytes come from, and the
// write on the other disk, which fails with that error. For that it stays open past its last byte
// (autoDestroy): a stream that gave all it had closes by itself, and nobody hears when it is
// destroyed after that. So a disk that took every byte and never answered held its copy for good,
// and every copy behind it.
function bytes_counted(source, watch, seen)
{
    const counted = new stream.Transform({
        autoDestroy: false,
        transform: function (chunk, encoding, callback) {
            watch.read(chunk.length);
            seen(chunk);
            callback(null, chunk);
        },
        flush: function (callback) {
            watch.whole();
            callback();
        },
        destroy: function (error, callback) {
            source.destroy(error);
            callback(error);
        },
    });
    source.on('error', e => counted.destroy(e));
    return source.pipe(counted);
}

// The file a tar carries now, by its own header, as the copy's line: {label, size, done}, a
// folder named as itself, each under the folder's name as a file alone is. False once the bytes
// are no tar it can follow; the line then keeps the last name it had, and the far end says what
// is wrong with them.
function tar_now(item, parser, chunk)
{
    let pieces;
    try {
        pieces = parser.push(chunk);
    }
    catch {
        return false;
    }
    for (const piece of pieces) {
        if (piece.type === 'file') {
            item.now = {label: `${item.name}/${piece.name}`, size: piece.size, done: 0};
        }
        else if ((piece.type === 'data') && (item.now !== null)) {
            item.now.done += piece.bytes.length;
        }
        else if (piece.type === 'dir') {
            item.now = {label: `${item.name}/${piece.name}/`, size: null, done: 0};
        }
    }
    return true;
}

function shorter_error(piece, ended_at)
{
    return new Error(`the file got shorter while it was copied: it had ${piece.size} bytes when the copy began, and ended at ${ended_at}`);
}

// One part of a file, up to its byte `last`, fetched straight from the disk it is on. True when
// it went, and piece.received says how much of the file is in: all of the part, or, its way
// broken halfway (piece.broke), as much as came, the next part then going through here. False
// when nothing went.
async function piece_straight(item, piece, last, from, to, ctx, moved)
{
    const start = piece.received;
    const done = await straight_step(item, from, {step: 'part', path: piece.from_path}, ctx, function (source, heard) {
        const read = {path: path_asked(item, source, piece.from_path), start, end: last};
        return to.part_fetch(Object.assign({read}, source), piece.dir, piece.name, piece.id, start, heard);
    }, function (line) {
        piece.flowing = line.taken;
        moved();
    });
    piece.flowing = 0;
    if (done === null) {
        return false;
    }
    piece.received = done.said.received;
    piece.broke = (done.lost !== undefined);
    moved();
    if ((piece.broke === false) && (piece.received <= last)) {
        throw shorter_error(piece, piece.received);
    }
    return true;
}

// The bytes of one step, brought by the disk they go to straight from the disk they are on: they
// never pass here. Answers what that disk says at the end, {said, lost}: `lost` is why the way
// between the two broke halfway, for a part that is in as far as said.received. Null when they
// did not go, no byte of them written: the step goes through here at once, and that is no try
// that failed. The copy says which way it goes, and why (way_say).
//
// fetch(source, heard) starts it. source is {peer, id, secret}, or {} for a copy within one
// disk, and heard({read, taken, whole, now}) is told how far it is, again and again. moved, called
// with the same, hears only what came further: a line that says nothing moved is no movement.
async function straight_step(item, from, words, ctx, fetch, moved)
{
    const source = await straight_open(item, from, ctx);
    if (source === null) {
        return null;
    }
    paused_throw(ctx.queue);
    if (item.cancelled) {
        throw new Error('the copy was stopped');
    }
    let going = null;
    let is_over = false;
    let read = 0;
    let taken = 0;
    const held = ctx.straight.get(item.id);
    const watch = stall_watch(item, ctx, Object.assign({way: 'straight'}, words), function (error) {
        going.destroy(error);
    });
    item.abort = function () {
        going.destroy(new Error('the copy was stopped'));
    };
    try {
        going = fetch(source, function (line) {
            // Given up, its disk may still say a word: the copy goes another way by now
            if (is_over) {
                return;
            }
            held.away = 0;
            way_say(item, ctx, 'straight', '');
            if (line.whole === true) {
                watch.whole();
            }
            if ((line.read > read) || (line.taken > taken)) {
                watch.read(Math.max(0, line.read - read));
                watch.taken(Math.max(0, line.taken - taken));
                read = Math.max(read, line.read);
                taken = Math.max(taken, line.taken);
                moved(line);
            }
            watch.heard();
        });
        const done = await going.answer;
        way_say(item, ctx, 'straight', '');
        if (done.lost !== undefined) {
            straight_lost(item, ctx, done.lost);
        }
        return done;
    }
    catch (error) {
        if (error.code === 'EPEERAWAY') {
            // To hear that nobody answers may take seconds: it is asked again after one step,
            // then after three, seven…
            held.away++;
            held.skip = Math.min(AWAY_STEPS_MAX, 2**held.away - 1);
            way_say(item, ctx, 'serviceman', `${item.to.disk} does not reach ${item.from.disk} at ${error.message}`);
            return null;
        }
        if (error.code === 'EPEERLOST') {
            straight_lost(item, ctx, error.message);
            return null;
        }

        // A way that opens and then carries nothing would hold every step up as long: the rest
        // of the copy goes through here
        if (error.stalled === true) {
            error.straight = true;
            held.off = `${error.message} on the way from ${item.from.disk} to ${item.to.disk}`;
        }
        throw error;
    }
    finally {
        is_over = true;
        watch.stop();
        delete item.abort;
    }
}

// What the disk copied to needs to fetch a step by itself, or null when the bytes go through
// here. The disk copied from is told first: it opens what is copied, and nothing else, to
// whoever names this copy and its secret, once a try. What is known of the way meanwhile:
//
//     secret    what the copy is opened with, null while it is not
//     off       why it is not asked again before the copy is over
//     away      how many times in a row nobody answered there, and `skip`, how many steps go
//               through here before it is asked again
async function straight_open(item, from, ctx)
{
    if (ctx.straight_of === undefined) {
        return null;
    }
    if (ctx.straight.has(item.id) === false) {
        ctx.straight.set(item.id, {secret: null, off: '', away: 0, skip: 0});
    }
    const held = ctx.straight.get(item.id);
    const {peer, why} = ctx.straight_of(item.from.disk, item.to.disk);
    if ((held.off !== '') || (why !== '')) {
        way_say(item, ctx, 'serviceman', (held.off === '') ? why : held.off);
        return null;
    }
    if (peer === null) {
        return {};
    }
    if (held.skip > 0) {
        held.skip--;
        return null;
    }
    if (held.secret === null) {
        const secret = crypto.randomBytes(32).toString('hex');
        await from.copy_grant(item.id, secret, item.from.path, item.from.box === true);
        held.secret = secret;
    }
    return {peer, id: item.id, secret: held.secret};
}

// What the copy opened on the disk it comes from is shut: with each try, over or not, and when
// its way broke, since that disk may have forgotten it. The next step that goes opens it again.
function straight_close(item, ctx)
{
    const held = ctx.straight.get(item.id);
    if (held === undefined) {
        return;
    }
    held.away = 0;
    held.skip = 0;
    if (held.secret === null) {
        return;
    }
    held.secret = null;
    const from = ctx.disk_of(item.from.disk);

    // Away, it has shut it by itself: what it opened ends with its link
    if (from !== null) {
        from.copy_grant_end(item.id).catch(ignore);
    }
}

function straight_lost(item, ctx, why)
{
    straight_close(item, ctx);
    way_say(item, ctx, 'serviceman', `the way from ${item.from.disk} to ${item.to.disk} broke: ${why}`);
}

// Which way the copy's bytes go now, and a line when that changes
function way_say(item, ctx, way, why)
{
    if ((item.way === way) && (item.way_why === why)) {
        return;
    }
    item.way = way;
    item.way_why = why;
    ctx.log('transfer_way', Object.assign({id: item.id, from: item.from.disk, to: item.to.disk, way}, (why === '') ? {} : {why}));
}

// A path of the disk copied from as it is asked straight: from what that disk opened, `.` being
// the file or the folder copied itself. Within one disk nothing is opened, and it is the path.
function path_asked(item, source, full)
{
    return (source.peer === undefined) ? full : kept_path(path.posix.relative(item.from.path, full));
}

// Every name under a folder, as the disk it is on walks it: {files, dirs, links, others,
// unread}, each path relative to the folder. A walk that stands still is cut as a copy is; one
// that names a path that is not under the folder fails whole (line_refusal).
function walk_read(item, disk, dir, ctx)
{
    if (disk.tree === undefined) {
        return Promise.reject(new Error('this disk cannot list a whole tree'));
    }
    return new Promise(function (resolve, reject) {
        const walk = {files: [], dirs: [], links: [], others: [], unread: [], modes: []};
        const stream = disk.tree(dir, {hash: false, skip: [], modes: item.exact ? true : undefined});
        const watch = stall_watch(item, ctx, {step: 'walk', path: dir}, function (error) {
            stream.destroy(error);
        });
        stream.on('close', watch.stop);
        let rest = '';
        let ended = false;
        stream.on('data', function (chunk) {
            watch.read(chunk.length);
            const lines = (rest + chunk.toString('utf8')).split('\n');
            rest = lines.pop();
            for (const text of lines) {
                if (text.trim() === '') {
                    continue;
                }
                const line = object_from_line(text);
                if (line === null) {
                    stream.destroy(new Error('the disk said a line that is no JSON object'));
                    return;
                }
                const refusal = line_refusal(item, line);
                if (refusal !== null) {
                    stream.destroy(new Error(refusal));
                    return;
                }
                if (line.type === 'file') {
                    walk.files.push({path: line.path, size: line.size, mode: line.mode, mtime_ms: date_of(line)});
                }
                else if (line.type === 'dir') {
                    walk.dirs.push(line.path);
                    if (item.exact) {
                        walk.modes.push({path: line.path, mode: line.mode});
                    }
                }
                else if (line.type === 'link') {
                    walk.links.push({path: line.path, target: line.target});
                }
                else if (line.type === 'other') {
                    walk.others.push(line.path);
                }
                else if (line.type === 'error') {
                    walk.unread.push({path: line.path, error: line.error});
                }
                else if (line.type === 'end') {
                    ended = true;
                }
            }
        });
        stream.on('error', function (error) {
            watch.stop();
            reject(error);
        });
        stream.on('end', function () {
            watch.stop();
            if (ended === false) {
                reject(new Error('the walk of the folder stopped short'));
                return;
            }
            resolve(walk);
        });
    });
}

// The walk with some folders of it left out, each with all under it: they go another way
function walk_without(walk, without)
{
    function kept(name) {
        return without.every(v => (name !== v) && (name.startsWith(`${v}/`) === false));
    }

    walk.files = walk.files.filter(v => kept(v.path));
    walk.dirs = walk.dirs.filter(v => kept(v));
    walk.links = walk.links.filter(v => kept(v.path));
    walk.others = walk.others.filter(v => kept(v));
    walk.unread = walk.unread.filter(v => kept(v.path));
    walk.modes = walk.modes.filter(v => kept(v.path));
}

// An exact copy that cannot have one of its names has none: it ends for good, and says which
function unread_error(item, name, said)
{
    const out = new Error(`${path_said((name === '') ? item.from.path : `${item.from.path}/${name}`)} could not be copied: ${said}`);
    out.lasting = true;
    return out;
}

// Why a line of the walk is not taken, or null when it is. The walk is the word of the disk the
// folder is on, and the copy makes, writes and links under every path of it on the other disk:
// so a path is one under the folder, written the one way a walk writes it. That is the rule a
// tar's names are held to (tar_parser), with nothing for the rule to tidy: no root, no `..`,
// no `.` and no empty part. The folder itself, the empty path, is what an error alone names: a
// folder that could not be read. One refusal fails the walk and the copy for good, before
// anything is written: a disk that named one such path is not trusted with the rest.
//
// A link's target is not checked: it is not a path of the copy but the link's own text, kept as
// it was, and a link may point anywhere (`../lib`, `/etc/hosts`). No file of this copy is
// written through it, the links being made last (steps_of), and none of a later copy, the disk
// copied to being kept within the folder (disk_kept).
function line_refusal(item, line)
{
    if (['file', 'dir', 'link', 'other', 'error'].includes(line.type) === false) {
        return null;
    }
    try {
        if ((typeof line.path === 'string') && ((line.path !== '') || (line.type === 'error')) && (tar_parser.name_checked(line.path) === line.path)) {
            return null;
        }
    }
    catch {
        // The rule's own refusal, an absolute path or one with `..`: said below, as a walk's
    }
    return `${item.from.disk} walked the folder and named ${path_said(line.path)}, which is no path under it: nothing was copied`;
}

// A path as a refusal says it: as JSON, so one with a line break stays one line, and cut when
// it is longer than a refusal should be
function path_said(value)
{
    const text = String(JSON.stringify(value));
    return (text.length > PATH_SAID_CHARS) ? `${text.slice(0, PATH_SAID_CHARS)}…` : text;
}

// What a folder's copy does, in order. Small files go in tars when both agents can, with the
// folders that are empty; otherwise every file goes alone and the empty folders are made each
// by itself. Links come last, so no file of this copy is written through one of them.
function steps_of(item, walk, from, to, ctx)
{
    const tars = can(from, 'folder_copy') && can(to, 'tar_put');
    const full = new Set();
    for (const name of [].concat(walk.files.map(v => v.path), walk.dirs, walk.links.map(v => v.path), walk.others, walk.unread.map(v => v.path))) {
        const parts = name.split('/');
        for (let i = 1; i < parts.length; i++) {
            full.add(parts.slice(0, i).join('/'));
        }
    }
    const empty = walk.dirs.filter(v => (full.has(v) === false));
    const out = [{kind: 'root'}];
    let batch = null;
    for (const file of walk.files) {
        if ((tars === false) || (file.size > ctx.small_bytes)) {
            out.push({kind: 'file', file});
            continue;
        }
        if ((batch === null) || (batch.bytes + file.size > BATCH_BYTES) || (batch.files.length >= BATCH_NAMES)) {
            batch = {kind: 'tar', files: [], dirs: [], bytes: 0};
            out.push(batch);
        }
        batch.files.push(file);
        batch.bytes += file.size;
    }
    if (tars) {
        for (let i = 0; i < empty.length; i += BATCH_NAMES) {
            out.push({kind: 'tar', files: [], dirs: empty.slice(i, i + BATCH_NAMES), bytes: 0});
        }
    }
    else if (empty.length > 0) {
        out.push({kind: 'dirs', names: empty, done: 0});
    }
    if ((walk.links.length > 0) && can(to, 'folder_copy')) {
        out.push({kind: 'links', links: walk.links, done: 0});
    }
    return out;
}

function can(disk, feature)
{
    return (disk.can === undefined) ? false : disk.can(feature);
}

function step_bytes(step)
{
    if (step.kind === 'tar') {
        return step.bytes;
    }
    if (step.kind === 'file') {
        return step.file.size;
    }
    return 0;
}

function step_files(step)
{
    if (step.kind === 'tar') {
        return step.files.length;
    }
    if ((step.kind === 'file') && (step.left !== true)) {
        return 1;
    }
    return 0;
}

// A name that was not copied: counted, and kept by name while there are few
function left_add(item, name, error)
{
    left_named(item, 'unread', name, error);
}

// One name of a folder that is not copied, counted as what it is, and kept by its name while few are
function left_named(item, key, name, error)
{
    item.left[key] = (item.left[key] || 0) + 1;
    if (item.left.names.length < LEFT_KEPT) {
        item.left.names.push({path: name, said: error});
    }
}

function left_count(item)
{
    return item.left.links + item.left.others + item.left.unread + (item.left.room || 0);
}

// What a folder's copy left out, in a few words; nothing when it left nothing
function left_said(item)
{
    if (item.kind !== 'dir') {
        return '';
    }
    const said = [];
    if (item.left.unread > 0) {
        said.push(`${item.left.unread} ${plural(item.left.unread, 'name', 'names')} could not be copied`);
    }
    if (item.left.links > 0) {
        said.push(`${item.left.links} ${plural(item.left.links, 'link', 'links')} left out: ${item.to.disk}'s agent makes no links yet`);
    }
    if ((item.left.room || 0) > 0) {
        said.push(`${item.left.room} ${plural(item.left.room, 'file', 'files')} did not fit`);
    }
    if (item.left.others > 0) {
        said.push(`${item.left.others} ${plural(item.left.others, 'socket or device', 'sockets or devices')} left out`);
    }
    return said.join(' · ');
}

function plural(n, one, many)
{
    return (n === 1) ? one : many;
}

function disk_or_throw(disk_of, name)
{
    const out = disk_of(name);
    if (out === null) {
        throw new Error(`${name} cannot be reached`);
    }
    return out;
}

// The folder a folder's copy makes, `<dir>/<name>`, as the disk it is on is told it. A folder
// called `~` copied into a folder written without a root is a name there, and nobody's home.
function folder_of(item)
{
    const joined = path.posix.join(item.to.dir, item.name);
    return (joined.startsWith('~') && (item.to.dir.startsWith('~') === false)) ? `./${joined}` : joined;
}

// The disk a folder's copy is written through: the one of that name the host keeps within a
// folder, the one the copy makes (folder_of), or the one copied into for the folder itself.
// That folder is where the kept disk starts, a path is told to it from there (kept_path), and
// it refuses, with EACCES, the path and the words `is outside`, whatever a path names, through
// links too, that is not inside the folder. So nothing the disk copied from says, a walk's path
// or a tar's name, and no link already there, takes a write of the copy out of its folder. A
// host that cannot keep the disk so throws and says why, and the copy ends with its words:
// waiting changes nothing there.
function disk_kept(disk_of, item, within)
{
    let out;
    try {
        out = disk_of(item.to.disk, within, item.exact);
    }
    catch (error) {
        error.lasting = true;
        throw error;
    }
    if (out === null) {
        throw new Error(`${item.to.disk} cannot be reached`);
    }
    return out;
}

// A path of a folder's copy as the disk kept within the folder is told it: from the folder,
// `.` being the folder itself. Written so, a name is a name whatever it looks like: a folder
// called `~` is not the home, as `./-x` is no option to tar.
function kept_path(rel)
{
    return ((rel === '') || (rel === '.')) ? '.' : `./${rel}`;
}

// What a failed write of a folder's copy ends with. When the kept disk refused the path as one
// outside the folder, it is the copy's own words, for good: the name is under the folder, so
// it is a link there that leads out, one a copy before may have made, or the owner. The copy
// stops rather than leaving the name out: the disk copied from named what the other would
// not write. `rel` is the path under the folder, said in full, under the folder copied into;
// null for a name of a tar, which only the disk has read: the path is then the one its refusal
// names; and '' for the folder itself, whose name leads out of the folder copied into. Any
// other error is passed on as it came. The words that say what happened come first, the path
// after them: a page shows the start of a long line.
function outside_error(item, rel, error)
{
    const found = RE_OUTSIDE.exec(error.message);
    if (found === null) {
        return error;
    }
    let said = `on ${item.to.disk} the name ${item.name} leads out of the folder copied into, ${path_said(item.to.dir)}: nothing was copied`;
    if (rel !== '') {
        said = `a link on ${item.to.disk} leads out of ${item.name}, the folder being copied: ${path_said((rel === null) ? path_named(found[1]) : `${folder_of(item)}/${rel}`)} lies outside it, and the copy stopped`;
    }
    const out = new Error(said);
    out.lasting = true;
    return out;
}

// The path a kept disk's refusal names: written there as JSON, and said as it is written when
// it is none
function path_named(text)
{
    try {
        return JSON.parse(text);
    }
    catch {
        return text;
    }
}

// A finish whose answer was lost leaves no part behind and the file in place: nothing is in,
// yet the file is there, as big as it should be, and of the date it had where it came from, or,
// by an agent that gives it none, no older than the finish
async function finished_already(piece, to)
{
    if ((piece.received !== 0) || (piece.finish_sent_at === null)) {
        return false;
    }
    let stat;
    try {
        stat = await to.stat(piece.path);
    }
    catch {
        return false;
    }
    const dated = Number.isFinite(piece.mtime_ms) && (Math.abs(stat.mtime_ms - piece.mtime_ms) < SAME_DATE_MS);
    if ((stat.size !== piece.size) || ((dated === false) && (stat.mtime_ms < piece.finish_sent_at - FINISH_SLACK_MS))) {
        return false;
    }
    piece.received = piece.size;
    return true;
}

// Paused, the copy stands where it stopped until Resume or Cancel; the time it stands is not
// counted as its own
async function pause_wait(item, ctx)
{
    if (ctx.queue.paused === false) {
        return;
    }
    item.phase = 'paused';

    // One that stood paused when the host started again is paused since then
    if (item.paused_at === null) {
        item.paused_at = Date.now();
    }
    item_keep(item, ctx);
    ctx.log('transfer_paused', {id: item.id, bytes: item.received});
    await new Promise(function (resolve) {
        item.wake = function () {
            delete item.wake;
            resolve();
        };
    });
    item.paused_ms += Date.now() - item.paused_at;
    item.paused_at = null;
    item.phase = 'copying';
    item_keep(item, ctx);
    if (item.cancelled === false) {
        ctx.log('transfer_resumed', {id: item.id});
    }
}

// A copy that reaches the next step paused stops there, as a part cut by Pause does
function paused_throw(queue)
{
    if (queue.paused) {
        throw new Error('the copy was paused');
    }
}

// A pause before trying again, counted down for whoever is watching; Cancel ends it at once
function wait_out(item, seconds)
{
    item.wait_s = seconds;
    return new Promise(function (resolve) {
        const timer = setInterval(function () {
            item.wait_s--;
            if (item.wait_s <= 0) {
                item.wake();
            }
        }, 1000);
        // A copy waiting for a machine does not keep the process alive
        timer.unref();
        item.wake = function () {
            clearInterval(timer);
            delete item.wake;
            resolve();
        };
    });
}

// A step's bytes, watched from both ends: read(bytes) as they come from the disk they are on,
// whole() once the last of them has come, taken(bytes) as the disk they go to says it took them.
// When neither has moved for stall_ms, cut(error) ends the step with an error that says so,
// error.stalled, and a line says how far each end got: the end that stood is the one to look at.
// The copy says it meanwhile, waits_for: the disk the bytes come from while the other has taken
// all that came, else the one they go to.
//
// The bytes of a step on its straight way pass this host by: the disk they go to says how far
// they are, several times a second whether they move or not, and heard() is told each time.
// Silent from one look to the next, that disk is the one that stands.
//
// Answers {read, whole, taken, heard, stop}.
function stall_watch(item, ctx, words, cut)
{
    const seen = {read: 0, taken: 0, whole: false, heard: null};
    item.moved_at = Date.now();
    item.waits_for = item.from.disk;
    const timer = setInterval(function () {
        if (seen.heard === false) {
            item.waits_for = item.to.disk;
        }
        if (seen.heard === true) {
            seen.heard = false;
        }
        const still_ms = Date.now() - item.moved_at;
        if (still_ms < ctx.stall_ms) {
            return;
        }
        clearInterval(timer);
        const error = new Error(`nothing moved for ${Math.round(still_ms/1000)}s`);
        error.stalled = true;
        ctx.log('transfer_stalled', Object.assign({id: item.id, from: item.from.disk, to: item.to.disk}, words, {read: seen.read, taken: seen.taken, still: `${Math.round(still_ms/1000)}s`}));
        cut(error);
    }, Math.min(1000, ctx.stall_ms));
    // A copy that stands still does not keep the process alive
    timer.unref();
    return {
        read: function (bytes) {
            seen.read += bytes;
            item.moved_at = Date.now();
            item.waits_for = item.to.disk;
        },
        whole: function () {
            seen.whole = true;
            item.waits_for = item.to.disk;
        },
        taken: function (bytes) {
            seen.taken += bytes;
            item.moved_at = Date.now();
            if ((seen.whole === false) && (seen.taken >= seen.read)) {
                item.waits_for = item.from.disk;
            }
        },
        heard: function () {
            seen.heard = true;
            item.waits_for = (seen.whole || (seen.taken < seen.read)) ? item.to.disk : item.from.disk;
        },
        stop: function () {
            clearInterval(timer);
        },
    };
}

// The speed across one copy while it runs: every second, how fast the last three seconds went
// (y) at how far the copy has come (x). A copy that carries on from where a drop left it goes
// back with the graph, never over itself. Answers with the function that stops it.
function sampler_start(item)
{
    const seen = [];
    const timer = setInterval(function () {
        if ((item.size === null) || (item.size === 0) || (item.phase !== 'copying')) {
            seen.length = 0;
            return;
        }
        const now = Date.now();
        seen.push([now, item.received]);
        while ((seen.length > 1) && (now - seen[0][0] > SAMPLE_SPAN_MS)) {
            seen.shift();
        }
        if (seen.length < 2) {
            return;
        }
        const speed = Math.max(0, (item.received - seen[0][1])*1000/(now - seen[0][0]));
        const x = Math.min(1, item.received/item.size);
        const samples = item.samples.filter(v => v.x <= x);
        samples.push({x, y: speed});
        item.samples = (samples.length > SAMPLES_MAX) ? samples.filter((v, index) => (index % 2 === 0)) : samples;
    }, SAMPLE_MS);
    timer.unref();
    return function () {
        clearInterval(timer);
    };
}

// What a part on its way has carried before the disk took it
function piece_flowing(piece)
{
    return (piece.flowing === undefined) ? 0 : piece.flowing;
}

module.exports = transfer_queue;
