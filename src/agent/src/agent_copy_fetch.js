const EventEmitter = require('events');
const agent_box_tar_get = require('./agent_box_tar_get');
const agent_box_tar_put = require('./agent_box_tar_put');
const agent_copy_ask = require('./agent_copy_ask');
const agent_file_get = require('./agent_file_get');
const agent_file_part_put = require('./agent_file_part_put');
const agent_tar_get = require('./agent_tar_get');
const agent_tar_put = require('./agent_tar_put');
const tunnel_window = require('../../helpers/tunnel_window');

// How often it says how far it is
const SAY_EVERY_MS = 250;

// A step of a copy that this machine fetches by itself, from the agent of the machine it is on
// or from its own disk, past serviceman: a part of a file or a tar of many, written here by what
// writes one that comes through serviceman. It answers the way a socket does, so the tunnel
// carries it, and what it says there is lines, one JSON object each:
//
//     {read, taken, whole, now}
//                           bytes read from the other machine and written to this disk, whether
//                           the last of them has come, and the file of a tar on its way, {name,
//                           size, done}. Said again and again, whether anything moved or not: a
//                           machine that waits for the other says so, one that stands is silent
//     {said, lost}          the last one: what the writer says of a part or a tar that is in. Of a
//                           part whose way broke, how much of it is in, and `lost`, why
//
//     target = {peer, id, secret, read}, or tar or box in place of read (agent_copy_ask); without
//     peer, read, tar or box is of this machine's own disk. And where it goes, part, tar_put or
//     box_put, as when serviceman sends it.
//
// Nothing is touched on this disk before the first byte has come.
function agent_copy_fetch(options, target)
{
    const out = new EventEmitter();
    const source = source_open(options, target);

    // Whether the bytes come: said at once, before the first of them
    let open = (target.peer === undefined);
    let writer = null;
    let lost = null;
    let read = 0;
    let taken = 0;
    let whole = false;
    const timer = setInterval(moved_say, SAY_EVERY_MS);
    timer.unref();
    out.destroyed = false;
    out.setNoDelay = function () {};
    out.write = function () {};
    out.end = function () {};
    out.pause = function () {};
    out.resume = function () {};
    out.destroy = function () {
        out.destroyed = true;
        clearInterval(timer);
        source.destroy();
        if (writer !== null) {
            writer.destroy();
        }
    };
    source.on('open', function () {
        open = true;
        moved_say();
    });
    source.on('data', function (chunk) {
        writer_open();
        if (out.destroyed) {
            return;
        }
        read += chunk.length;
        writer.write(chunk, function () {
            taken += chunk.length;
            source.resume();
        });

        // A disk slower than the way holds the way back, not this machine's memory
        if (read - taken >= tunnel_window.FILE_WINDOW_BYTES) {
            source.pause();
        }
    });
    source.on('end', function () {
        whole = true;
        writer_open();
        if (out.destroyed === false) {
            writer.end();
        }
    });
    source.on('error', function (error) {
        if ((writer === null) || (error.code !== 'EPEERLOST')) {
            fail(error);
            return;
        }

        // The way broke halfway. What serviceman sends in its place starts once this writer has
        // let go of the disk: a part keeps what came, a tar drops the file it was in.
        if (target.part === undefined) {
            writer.once('close', function () {
                fail(error);
            });
            writer.destroy();
            return;
        }
        lost = error;
        writer.end();
    });

    function writer_open() {
        if ((writer !== null) || out.destroyed) {
            return;
        }
        try {
            writer = writer_of(options, target);
        }
        catch (error) {
            fail(error);
            return;
        }
        writer.on('error', fail);
        writer.on('data', function (chunk) {
            const said = JSON.parse(chunk.toString('utf8'));
            moved_say();
            line_say((lost === null) ? {said} : {said: {received: (lost.lies === true) ? target.part.offset : said.received}, lost: lost.message});
        });
        writer.on('end', function () {
            clearInterval(timer);
            out.emit('end');
            out.destroyed = true;
            out.emit('close');
        });
    }

    function moved_say() {
        if (open) {
            line_say({read, taken, whole, now: ((writer === null) || (writer.now === undefined)) ? null : writer.now});
        }
    }

    function line_say(line) {
        out.emit('data', Buffer.from(`${JSON.stringify(line)}\n`));
    }

    function fail(error) {
        if (out.destroyed) {
            return;
        }
        out.destroy();
        out.emit('error', error);
    }

    return out;
}

function writer_of(options, target)
{
    if (target.part !== undefined) {
        return agent_file_part_put(target.part);
    }
    return (target.box_put === undefined) ? agent_tar_put(target.tar_put) : agent_box_tar_put(options, target.box_put);
}

function source_open(options, target)
{
    if (target.peer !== undefined) {
        return agent_copy_ask(target);
    }
    if (target.box !== undefined) {
        return agent_box_tar_get(options, target.box);
    }
    return (target.read === undefined) ? agent_tar_get(target.tar) : agent_file_get(target.read);
}

module.exports = agent_copy_fetch;
