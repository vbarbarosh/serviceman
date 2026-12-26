const gzip_file_begin = require('./gzip_file_begin');
const path = require('path');
const private_dir_make = require('./private_dir_make');
const token_terminals_dir = require('./token_terminals_dir');
const token_terminals_of = require('./token_terminals_of');
const token_terminals_size_add = require('./token_terminals_size_add');
const token_terminals_trim = require('./token_terminals_trim');
const token_use_time_from_ms = require('./token_use_time_from_ms');

// A part takes this much, not packed, then the next one is begun: a player reads a part whole,
// and draws it from its beginning to get to any moment of it, which is well under a second
const PART_BYTES = 8*1024*1024;
// A disk that did not take a part is tried again with the next one this long after
const RETRY_MS = 60*1000;
const FILE_MODE = 0o600;

// The recording of one terminal, on the disk as it is made: asciicast v2, which `asciinema play`
// plays (https://docs.asciinema.org/manual/asciicast/v2/), packed with gzip. It comes in parts,
// each begun with the screen as it stood, so each plays by itself, and the oldest can go
// (token_terminals_trim).
//
//     about = {token_id, use_id, title, failed}
//     failed(reason)    a part could not be written, and why
//
// Answers {is_due, part_begin, write, end}: is_due(at) says whether a part is to be begun, the
// first, the next, or another try after a disk that took none; part_begin(at, size, screen)
// begins it, `screen` what draws the screen as it stands, '' for the first; write(at, code, text)
// writes an event, "o" for what was shown and "r" for a size, and resolves when there is room
// for more; end() resolves once all of it is on the disk. Every `at` is in ms.
function terminal_cast_begin(app, about)
{
    let part = null;
    let last_at = 0;
    let failed_at = -Infinity;

    const terminals = token_terminals_of(app);
    const dir = token_terminals_dir(app, about.token_id);
    return {is_due, part_begin, write, end};

    function is_due(at) {
        return (part === null) ? ((at - failed_at) >= RETRY_MS) : (part.bytes >= PART_BYTES);
    }

    async function part_begin(at, size, screen) {
        await end();
        const time = token_use_time_from_ms(at);
        const file = path.join(dir, `${about.use_id}.${time}.cast.gz`);
        try {
            await private_dir_make(dir);
        }
        catch (error) {
            part_failed(null, error);
            return;
        }
        terminals.began = (terminals.began === null) ? time : terminals.began;
        terminals.writing.add(file);
        const begun = {at, bytes: 0, file, gzip: null};
        begun.gzip = gzip_file_begin(file, {
            mode: FILE_MODE,
            wrote: function (bytes) {
                token_terminals_size_add(app, about.token_id, time, bytes);
                token_terminals_trim(app);
            },
            failed: v => part_failed(begun, v),
        });
        part = begun;
        last_at = at;
        const header = {version: 2, width: size.cols, height: size.rows, timestamp: Math.floor(at/1000), title: about.title, env: {TERM: 'xterm-256color'}};
        await part.gzip.write(`${JSON.stringify(header)}\n`);
        if (screen !== '') {
            await write(at, 'o', screen);
        }
    }

    // A clock set back does not go back in a recording
    async function write(at, code, text) {
        if (part === null) {
            return;
        }
        last_at = Math.max(last_at, at);
        const line = `[${((last_at - part.at)/1000).toFixed(3)}, "${code}", ${JSON.stringify(text)}]\n`;
        part.bytes += Buffer.byteLength(line);
        await part.gzip.write(line);
    }

    // The disk did not take `begun`, null for a part that could not be begun at all
    function part_failed(begun, error) {
        failed_at = Date.now();
        if (begun !== null) {
            terminals.writing.delete(begun.file);
        }
        part = (part === begun) ? null : part;
        about.failed(error.message);
    }

    async function end() {
        const ended = part;
        part = null;
        if (ended !== null) {
            await ended.gzip.end();
            terminals.writing.delete(ended.file);
        }
    }
}

module.exports = terminal_cast_begin;
