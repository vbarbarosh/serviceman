const EventEmitter = require('events');
const agent_exec_bits = require('./agent_exec_bits');
const agent_file_mode = require('./agent_file_mode');
const agent_fs_path = require('./agent_fs_path');
const agent_part_name = require('./agent_part_name');
const fs = require('fs');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const path = require('path');
const tar_parser = require('../../../modules/file_manager/server/tar_parser');

// Many files the host is copying onto this machine as one tar, read as its bytes come. It
// answers the way a socket does, so the tunnel carries it without knowing the difference, and
// the one line it says back is what was written: {path, files, bytes}.
//
// Each file goes to a name of its own beside the real one until its last byte is in, then
// takes the real name and the time the tar gives it; a new one takes its run bits too. A stream that stops halfway leaves the
// files that were whole, and never half a file under the name of a whole one.
//
// A second name of a file that has two (a hard link) comes without bytes, and is written as a file
// of its own with those of the first. What else a tar may have, links and devices, is passed over.
//
// With target.exact, each file has the mode the tar gives it, one that was there already too: a
// key only its owner may read is that here as well, from its first byte on (agent_file_mode).
function agent_tar_put(target)
{
    const dir = agent_fs_path(target.dir, target.root);
    fs.mkdirSync(dir, {recursive: true});
    const parser = tar_parser();
    const out = new EventEmitter();
    // The file being written: {full, written, part, mode, mode_there, mtime_s, handle}
    let file = null;
    let files = 0;
    let bytes = 0;
    let failed = false;
    // One chunk is written after the other, each answered when it is on the disk
    let chain = Promise.resolve();
    out.destroyed = false;

    // The file on its way, for whoever says how far it is: {name, size, done}, size null for a folder
    out.now = null;
    out.setNoDelay = function () {};
    out.write = function (chunk, done) {
        let events;
        try {
            events = parser.push(chunk);
        }
        catch (error) {
            fail(error);
            return;
        }
        step(async function () {
            await events_write(events);
            // The answer is the credit the host waits for: a slow disk here slows the copy
            // instead of filling this memory
            done();
        });
    };
    out.end = function () {
        step(async function () {
            const refusal = parser.end();
            if (refusal !== null) {
                throw refusal;
            }
            out.emit('data', Buffer.from(`${JSON.stringify({path: dir, files, bytes})}\n`));
            out.emit('end');
            out.destroyed = true;
            out.emit('close');
        });
    };
    // Nothing comes back until the end, so there is nothing to hold back
    out.pause = function () {};
    out.resume = function () {};
    out.destroy = function () {
        out.destroyed = true;
        // A part that cannot be dropped, a folder put under its name meanwhile, stays: nobody
        // is left to hear of it, and a promise that fails in nobody's hands stops the agent
        chain = chain.then(part_drop).catch(ignore).then(function () {
            out.emit('close');
        });
    };

    function step(work) {
        chain = chain.then(function () {
            if (out.destroyed || failed) {
                return null;
            }
            return work();
        }).catch(fail);
    }

    function fail(error) {
        if (out.destroyed || failed) {
            return;
        }
        failed = true;
        out.emit('error', error);
    }

    async function events_write(events) {
        for (const piece of events) {
            if (out.destroyed || failed) {
                return;
            }
            if (piece.type === 'dir') {
                out.now = {name: piece.name, size: null, done: 0};
                fs.mkdirSync(agent_fs_path(path.join(dir, piece.name), target.root), {recursive: true});
            }
            else if (piece.type === 'file') {
                out.now = {name: piece.name, size: piece.size, done: 0};
                await file_open(piece);
            }
            else if (piece.type === 'data') {
                await bytes_write(piece.bytes);
            }
            else if (piece.type === 'file_end') {
                await file_close();
            }
            else if (piece.type === 'hard_link') {
                await hard_link_write(piece);
            }
        }
    }

    async function hard_link_write(piece) {
        const said = `the tar names ${JSON.stringify(piece.name)} as another name of ${JSON.stringify(piece.target)}`;

        // Held to the token's folders, as every name written here is: a tar made by hand may say any
        const first = agent_fs_path(path.join(dir, piece.target), target.root);
        if (fs.existsSync(first) === false) {
            throw new Error(`${said}, which is not there`);
        }
        const handle = await fs.promises.open(fs.realpathSync(first), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
        try {
            const stat = await handle.stat();
            if (stat.isFile() === false) {
                throw new Error(`${said}, which is no file`);
            }
            out.now = {name: piece.name, size: stat.size, done: 0};
            await file_open(piece);
            for await (const chunk of handle.createReadStream({autoClose: false})) {
                if (out.destroyed) {
                    return;
                }
                await bytes_write(chunk);
            }
            await file_close();
        }
        finally {
            await handle.close();
        }
    }

    async function file_open(event) {
        // A name of the tar may lead out of the folder through a link already there
        const full = agent_fs_path(path.join(dir, event.name), target.root);
        fs.mkdirSync(path.dirname(full), {recursive: true});
        const replaced = fs.existsSync(full);
        // A file that is there is written over as itself: through a link to the file the link
        // points at, and with the permissions it had
        const written = replaced ? fs.realpathSync(full) : full;
        const part = path.join(path.dirname(written), agent_part_name(path.basename(written), '.part'));
        const mode = replaced ? fs.statSync(written).mode & 0o7777 : null;
        // The part is a file this agent makes, never one that was waiting there: a link planted
        // under that name would carry the bytes to wherever it points. A part a cut-off tar left
        // behind is cleared first, and the name is opened for a new file alone, following no
        // link. Only a part that was opened is this tar's to drop: a folder under that name
        // refuses the file and stays.
        fs.rmSync(part, {force: true});
        const handle = await fs.promises.open(part, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, (target.exact === true) ? 0o600 : 0o666);
        file = {written, part, mode, mode_there: event.mode, mtime_s: event.mtime_s, handle};
    }

    async function bytes_write(chunk) {
        let at = 0;
        while (at < chunk.length) {
            const said = await file.handle.write(chunk, at, chunk.length - at);
            at += said.bytesWritten;
        }
        bytes += chunk.length;
        out.now.done += chunk.length;
    }

    // The last byte is in: the file takes its name and the time it had where it came from,
    // which is how a listing tells it from one cut short
    async function file_close() {
        await file.handle.close();
        file.handle = null;
        if (out.destroyed) {
            return;
        }
        // Still the file this agent wrote, not something put in its place meanwhile: a link
        // there would take the mode to the file it points at, and then the file's name
        if (fs.lstatSync(file.part).isFile() === false) {
            throw new Error(`${file.part} is not the file that was written`);
        }
        if (target.exact === true) {
            agent_file_mode(file.part, file.mode_there);
        }
        else if (file.mode !== null) {
            fs.chmodSync(file.part, file.mode);
        }
        else {
            agent_exec_bits(file.part, file.mode_there);
        }
        fs.renameSync(file.part, file.written);
        // The time is given to the name itself, never through a link to the file it points at
        fs.lutimesSync(file.written, file.mtime_s, file.mtime_s);
        files++;
        file = null;
    }

    async function part_drop() {
        if (file === null) {
            return;
        }
        if (file.handle !== null) {
            await file.handle.close().catch(function () {});
        }
        fs.rmSync(file.part, {force: true});
        file = null;
    }

    return out;
}

module.exports = agent_tar_put;
