const log_bind = require('./log_bind');
const object_from_line = require('../../../helpers/object_from_line');
const remote_call = require('./remote_call');
const remote_can = require('./remote_can');
const tunnel_open = require('./tunnel_open');

// A folder is a handful of names over a link that is already up; the wait is for a machine
// thinking about it
const FS_TIMEOUT_MS = 15000;
// A delete walks the whole folder: an app's node_modules on a slow disk is minutes. Given up
// sooner, the agent goes on deleting, and a new version written there meanwhile loses files.
const REMOVE_TIMEOUT_MS = 600000;
// The longest line a machine fetching a copy says of it: a path of its disk and a few numbers
const SAID_LINE_BYTES = 256*1024;

// The disk of one machine as the File Manager module asks for it. Every call goes over the
// link its agent dialled, and the bytes are kept nowhere on this host. The agent answers as
// its own user, and ~ is that user's home.
//
// options.root, the folders a token of the control door is kept within, goes with every call:
// the agent refuses whatever lies outside them, and a path written without a root, or the
// starting folder, is under the first. options.exact goes with every file written: each has the
// mode it had where it came from, not this machine's default.
function remote_disk(app, remote, options)
{
    const exact = ((options !== undefined) && (options.exact === true)) ? true : undefined;
    const root = ((options === undefined) || (Array.isArray(options.root) === false)) ? undefined : options.root;
    const home = (root === undefined) ? '~' : '';
    return {
        // Whether this machine's agent does that already: an older one copies a folder in
        // plainer steps
        can: function (feature) {
            return remote_can(remote, feature);
        },
        list: function (asked) {
            return remote_call(app, remote, 'fs_list', {path: ((asked === null) || (asked === '')) ? home : asked, root}, FS_TIMEOUT_MS);
        },
        stat: function (asked) {
            return remote_call(app, remote, 'fs_stat', {path: asked, root}, FS_TIMEOUT_MS);
        },
        read: function (asked, range) {
            return tunnel_open(remote, {read: Object.assign({path: asked, root}, (range === null) ? {} : {start: range.start, end: range.end})});
        },
        tar: function (dir, names, asked) {
            return tunnel_open(remote, {tar: {dir: (dir === '') ? home : dir, names, paths: (asked !== undefined) && (asked.paths === true), root}});
        },
        tree: function (dir, asked) {
            return tunnel_open(remote, {tree: {path: ((dir === null) || (dir === '')) ? home : dir, hash: asked.hash, skip: asked.skip, modes: asked.modes, root}});
        },
        watch: function (dir, asked) {
            return tunnel_open(remote, {watch: {path: ((dir === null) || (dir === '')) ? home : dir, tree: asked.tree, skip: asked.skip, root}});
        },
        write: async function (dir, name, req) {
            try {
                return await file_send(remote, {file: {dir, name, root}}, req);
            }
            catch (error) {
                throw new Error(`${remote.name}: ${error.message}`);
            }
        },
        rename: function (from, to) {
            return remote_call(app, remote, 'fs_rename', {from, to, root}, FS_TIMEOUT_MS);
        },
        remove: function (asked) {
            return remote_call(app, remote, 'fs_delete', {path: asked, root}, REMOVE_TIMEOUT_MS);
        },
        mkdir: function (asked) {
            return remote_call(app, remote, 'dir_create', {path: asked, root}, FS_TIMEOUT_MS);
        },
        mounts: async function (full) {
            return (await remote_call(app, remote, 'fs_mounts', {path: full, root}, FS_TIMEOUT_MS)).items;
        },
        room: function (dir, asked) {
            return remote_call(app, remote, 'fs_room', {path: ((dir === null) || (dir === '')) ? home : dir, root, dev: (asked === undefined) ? undefined : asked.dev}, FS_TIMEOUT_MS);
        },
        write_tar: function (dir, source, taken) {
            return file_send(remote, {tar_put: {dir, root, exact}}, source, taken);
        },
        part_stat: function (dir, name, id) {
            return remote_call(app, remote, 'file_part_stat', {dir, name, id, root}, FS_TIMEOUT_MS);
        },
        part_write: function (dir, name, id, offset, source, taken) {
            return file_send(remote, {part: {dir, name, id, offset, root, exact}}, source, taken);
        },
        part_finish: function (dir, name, id, size, mode, mtime_ms) {
            return remote_call(app, remote, 'file_part_finish', {dir, name, id, size, mode, mtime_ms, root, exact}, FS_TIMEOUT_MS);
        },
        link_create: function (asked, target) {
            return remote_call(app, remote, 'link_create', {path: asked, target, root}, FS_TIMEOUT_MS);
        },
        part_remove: function (dir, name, id) {
            return remote_call(app, remote, 'file_part_remove', {dir, name, id, root}, FS_TIMEOUT_MS);
        },
        // The folders of an exact copy given the modes they had, {path, mode}, in this order
        dir_modes: function (dirs) {
            return remote_call(app, remote, 'dir_modes', {dirs, root}, FS_TIMEOUT_MS);
        },
        // One file or folder of this disk opened to the machine it is copied to, and shut; as a
        // box, a folder a container writes or a docker volume, read whole and as root
        copy_grant: function (id, secret, asked, box) {
            return remote_call(app, remote, 'copy_grant', Object.assign({id, secret}, box ? {box: asked} : {path: asked}), FS_TIMEOUT_MS);
        },
        copy_grant_end: function (id) {
            return remote_call(app, remote, 'copy_grant_end', {id}, FS_TIMEOUT_MS);
        },
        part_fetch: function (source, dir, name, id, offset, heard) {
            return copy_fetch(remote, Object.assign({part: {dir, name, id, offset, root, exact}}, source), heard);
        },
        tar_fetch: function (source, dir, heard) {
            return copy_fetch(remote, Object.assign({tar_put: {dir, root, exact}}, source), heard);
        },
        // A folder a container writes, or a docker volume, whole, as one tar read and written as
        // root by docker on this machine (agent_box_argv): how much it holds, its bytes, and the
        // same written here, sent from this host or fetched straight from the other machine
        box_size: async function (source) {
            return (await remote_call(app, remote, 'box', {action: 'size', source}, REMOVE_TIMEOUT_MS)).bytes;
        },
        box_tar: function (source) {
            return tunnel_open(remote, {box_tar: {source}});
        },
        box_write: function (target, bytes, taken) {
            return file_send(remote, {box_put: target}, bytes, taken);
        },
        box_fetch: function (source, target, heard) {
            return copy_fetch(remote, Object.assign({box_put: target}, source), heard);
        },
    };
}

// The bytes of one file, of one part of it, or of a tar of many, into a stream whose far end
// writes them. What comes back is the one line the machine writes when they are in — where the
// file landed and how big it is, how much of it is in so far, or how many files a tar made. The bytes come from a browser's request, or
// from a file read on another machine. taken(bytes), when given, hears each time the machine
// says it wrote some, so a copy can tell bytes that go from bytes that stand.
function file_send(remote, target, source, taken)
{
    return new Promise(function (resolve, reject) {
        const stream = tunnel_open(remote, target);
        if (taken !== undefined) {
            stream.on('taken', taken);
        }
        const said = [];
        stream.on('data', function (chunk) {
            said.push(chunk);
        });
        stream.on('error', reject);
        stream.on('end', function () {
            const text = Buffer.concat(said).toString('utf8').trim();
            if (text === '') {
                reject(new Error('the machine said nothing about the file'));
                return;
            }
            const answer = object_from_line(text);
            if (answer === null) {
                reject(new Error('the machine said of the file what is no JSON object'));
                return;
            }
            resolve(answer);
        });
        // Whoever was sending it hung up: the machine is left with nothing rather than the
        // half of a file that arrived — and a part with as much as was written, which the next
        // part asks about. It is told the error: a stream that goes without one after its last
        // byte is one that is done, and what it was sent would still be written, beside the next
        // try of it.
        source.on('aborted', function () {
            stream.destroy();
            reject(new Error('the copy was given up before the file was in'));
        });
        source.on('error', function (error) {
            stream.destroy(error);
            reject(error);
        });
        source.pipe(stream);
    });
}

// A step of a copy this machine's agent fetches by itself (agent_copy_fetch), its bytes past
// this host: {answer, destroy}. answer settles with the last thing it says: {said, lost}. heard,
// called with {read, taken, whole, now} as it goes, hears how far it is; destroy(error) ends the
// step.
function copy_fetch(remote, target, heard)
{
    const stream = tunnel_open(remote, {copy: target});

    // What is said of the copy as it goes is said under the copy's group, not the link's
    const moved = log_bind(heard);
    const answer = new Promise(function (resolve, reject) {
        let rest = '';
        let last = null;
        stream.on('data', function (chunk) {
            const lines = (rest + chunk.toString('utf8')).split('\n');
            rest = lines.pop();
            if (rest.length > SAID_LINE_BYTES) {
                stream.destroy(new Error('the machine said of the copy a line without an end'));
                return;
            }
            for (const text of lines) {
                const line = object_from_line(text);
                if ((line !== null) && (line.said !== undefined)) {
                    last = line;
                }
                else if ((line !== null) && Number.isFinite(line.read) && Number.isFinite(line.taken)) {
                    moved(line);
                }
            }
        });
        stream.on('error', reject);
        stream.on('end', function () {
            if ((last === null) || (last.said === null) || (typeof last.said !== 'object')) {
                reject(new Error('the machine said nothing about the copy'));
                return;
            }
            resolve(last);
        });

        // Closed with no error and no end, it is over all the same: a step nobody answers for
        // would hold up every copy behind it
        stream.on('close', function () {
            reject(new Error('the copy\'s stream was closed before the machine answered'));
        });
    });
    return {answer, destroy: v => stream.destroy(v)};
}

module.exports = remote_disk;
