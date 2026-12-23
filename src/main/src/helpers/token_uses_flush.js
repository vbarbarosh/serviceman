const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');
const token_use_time_from_ms = require('./token_use_time_from_ms');
const token_uses_dir = require('./token_uses_dir');
const token_uses_files = require('./token_uses_files');
const token_uses_locked = require('./token_uses_locked');
const token_uses_of = require('./token_uses_of');
const util = require('util');
const zlib = require('zlib');

const gzip = util.promisify(zlib.gzip);

// A file takes lines up to this size, then the next one is begun and this one packed: some ten
// thousand uses, read and looked through in a few hundredths of a second
const FILE_MAX_BYTES = 2*1024*1024;
// What one token's history may take on the disk: past it the oldest file goes. Packed, a use is
// some 40 bytes, so this is millions of them.
const KEEP_BYTES = 256*1024*1024;
// The hours counted are kept this long, longer than any chart of them goes back
const HOURS_KEEP_MS = 400*24*3600*1000;
// The counts are written this often at most: whole, each time, and a year of hours is most of a
// megabyte. A serviceman killed, not stopped, forgets what it counted since; the lines are there.
const COUNTS_WAIT_MS = 60*1000;
// A disk that takes no line says so in the log this often at most
const ERROR_WAIT_MS = 60*1000;
const [DIR_MODE, FILE_MODE] = [0o700, 0o600];

// What waits of a token's history, put on the disk: its lines at the end of the file each
// belongs in, and its counts. A disk that is full or read-only costs the history, never the
// request: the log says so, and serviceman goes on.
//
//     all    true to write the counts now, however soon after the last time
//
// Resolves once it is done, and what was asked of the files before it.
function token_uses_flush(app, id, all = false)
{
    const uses = token_uses_of(app, id);
    clearTimeout(uses.timer);
    clearTimeout(uses.counts_timer);
    uses.timer = null;
    uses.counts_timer = null;
    return token_uses_locked(uses, async function () {
        const lines = uses.queue.splice(0);
        try {
            if (lines.length > 0) {
                await lines_write(app, id, uses, lines);
            }
            const wait_ms = uses.counts_at + COUNTS_WAIT_MS - Date.now();
            if (uses.counts_changed && (all || (wait_ms <= 0))) {
                await counts_write(app, id, uses);
            }
            else if (uses.counts_changed && (uses.counts_timer === null)) {
                uses.counts_timer = setTimeout(function () {
                    token_uses_flush(app, id);
                }, wait_ms);
                uses.counts_timer.unref();
            }
        }
        catch (error) {
            if ((Date.now() - uses.error_at) >= ERROR_WAIT_MS) {
                uses.error_at = Date.now();
                log_event(app, 'token_uses_error', {token: id, lines: lines.length, reason: error.message});
            }
        }
    });
}

async function lines_write(app, id, uses, lines)
{
    const dir = token_uses_dir(app, id);
    await dir_make(app, dir);
    const files = await token_uses_files(app, id, uses);
    const texts = new Map();
    for (const line of lines) {
        const file = file_of(uses, line.id);
        texts.set(file, (texts.has(file) ? texts.get(file) : '') + line.text);
    }
    for (const [file, text] of texts) {
        const bytes = file.packed ? await gzip(text) : Buffer.from(text);
        await fs.promises.appendFile(path.join(dir, file.name), bytes, {mode: FILE_MODE});
        file.bytes += bytes.length;
    }

    // Every file but the newest is packed: the one a new file was begun after, and one left
    // plain by a serviceman that went down
    for (const file of files.slice(0, -1)) {
        if (file.packed === false) {
            await file_pack(dir, file);
        }
    }
    while ((files.length > 1) && (files.reduce((sum, v) => sum + v.bytes, 0) > KEEP_BYTES)) {
        await fs.promises.rm(path.join(dir, files[0].name), {force: true});
        files.shift();
    }
    if ((uses.begins === null) && (files[files.length - 1].bytes >= FILE_MAX_BYTES)) {
        uses.begins = token_use_time_from_ms(Date.now());
    }
}

// The state folder is there, a token was made in it; nothing makes it again once it is gone
async function dir_make(app, dir)
{
    for (const item of [path.dirname(dir), dir]) {
        try {
            await fs.promises.mkdir(item, {mode: DIR_MODE});
        }
        catch (error) {
            if (error.code !== 'EEXIST') {
                throw error;
            }
        }
    }
}

// The file a use's lines go in: the last one begun before the use was, so both lines of one that
// stays open are in one file, however long it stays. A use begun once the newest is full begins
// the next.
function file_of(uses, use_id)
{
    const files = uses.files;
    const first = (files.length === 0);
    if (first || ((uses.begins !== null) && (use_id >= uses.begins))) {
        const time = first ? use_id.slice(0, use_id.lastIndexOf('_')) : uses.begins;
        const out = {time, packed: false, name: `${time}.jsonl`, bytes: 0};
        files.push(out);
        uses.begins = null;
        return out;
    }
    for (let i = files.length - 1; i > 0; --i) {
        if (files[i].time <= use_id) {
            return files[i];
        }
    }
    return files[0];
}

// Packed beside the plain one first, which goes once the packed one is whole
async function file_pack(dir, file)
{
    const plain = path.join(dir, file.name);
    const name = `${file.time}.jsonl.gz`;
    const bytes = await gzip(await fs.promises.readFile(plain));
    await fs.promises.writeFile(path.join(dir, `${name}.new`), bytes, {mode: FILE_MODE});
    await fs.promises.rename(path.join(dir, `${name}.new`), path.join(dir, name));
    await fs.promises.rm(plain, {force: true});
    Object.assign(file, {packed: true, name, bytes: bytes.length});
}

async function counts_write(app, id, uses)
{
    const dir = token_uses_dir(app, id);
    await dir_make(app, dir);
    const oldest = new Date(Date.now() - HOURS_KEEP_MS).toISOString().slice(0, 13);
    for (const name of Object.keys(uses.counts.hours).filter(v => (v < oldest))) {
        delete uses.counts.hours[name];
    }
    uses.counts_changed = false;
    uses.counts_at = Date.now();
    const file = path.join(dir, 'counts.json');
    await fs.promises.writeFile(`${file}.new`, counts_text(uses.counts), {mode: FILE_MODE});
    await fs.promises.rename(`${file}.new`, file);
}

// JSON with an hour a line, so grep finds a day in it
function counts_text(counts)
{
    const hours = Object.keys(counts.hours).map(v => `${JSON.stringify(v)}: ${JSON.stringify(counts.hours[v])}`);
    return `{"used_at": ${JSON.stringify(counts.used_at)}, "hours": {\n${hours.join(',\n')}\n}}\n`;
}

module.exports = token_uses_flush;
