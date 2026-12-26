const fs = require('fs');
const stream = require('stream');
const zlib = require('zlib');

// How long what was written waits before it is on the disk
const FLUSH_MS = 1000;

// A new file, packed with gzip as it is written, whose lines are on the disk within a second:
// read while it is written, or left behind by a process that was killed, it gives every line up
// to then (`zcat` says it ends early, and shows them). One writer, from its beginning to its end.
//
//     options = {mode, wrote, failed}
//     wrote(bytes)     so many more bytes are packed into it
//     failed(error)    the disk did not take it, once; what is written after that goes nowhere
//
// Answers {write, end}: write(text) resolves when there is room for more, end() once all of it
// is on the disk.
function gzip_file_begin(file, options)
{
    let is_over = false;
    let timer = null;

    const gzip = zlib.createGzip();
    gzip.on('data', v => options.wrote(v.length));
    const ended = new Promise(function (resolve) {
        stream.pipeline(gzip, fs.createWriteStream(file, {flags: 'wx', mode: options.mode}), function (error) {
            is_over = true;
            clearTimeout(timer);
            if (error) {
                options.failed(error);
            }
            resolve();
        });
    });
    return {write, end};

    async function write(text) {
        if (is_over) {
            return;
        }
        if (timer === null) {
            timer = setTimeout(flush, FLUSH_MS);
            timer.unref();
        }
        if (gzip.write(text) === false) {
            await room_made(gzip);
        }
    }

    function flush() {
        timer = null;
        if (is_over === false) {
            gzip.flush(zlib.constants.Z_SYNC_FLUSH);
        }
    }

    function end() {
        if (is_over === false) {
            is_over = true;
            clearTimeout(timer);
            gzip.end();
        }
        return ended;
    }
}

// Once it takes more, or is gone
function room_made(gzip)
{
    return new Promise(function (resolve) {
        function done() {
            gzip.off('drain', done);
            gzip.off('close', done);
            resolve();
        }
        gzip.on('drain', done);
        gzip.on('close', done);
    });
}

module.exports = gzip_file_begin;
