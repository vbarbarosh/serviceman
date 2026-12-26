const fs = require('fs');
const log_event = require('./log_event');
const token_terminals_of = require('./token_terminals_of');
const token_terminals_read = require('./token_terminals_read');
const token_terminals_size_add = require('./token_terminals_size_add');
const token_terminals_sizes = require('./token_terminals_sizes');

// What the recordings of every token's terminals may take together: past it the oldest parts go,
// whoever's they are, so that a recording nobody thinks of never fills the disk
const KEEP_BYTES = 10*1024*1024*1024;
// Every folder is looked through for the oldest, so as many go as leave this much room, and the
// next look is this long after at the soonest
const ROOM_BYTES = 64*1024*1024;
const WAIT_MS = 60*1000;

// The oldest parts of the recordings taken away, once they take more than they may. A part being
// written stays, so a terminal that is open keeps its newest one; and so does every commands.log.
async function token_terminals_trim(app)
{
    const terminals = token_terminals_of(app);
    if (terminals.is_trimming || ((Date.now() - terminals.trimmed_at) < WAIT_MS)) {
        return;
    }
    terminals.is_trimming = true;
    try {
        const sizes = Array.from((await token_terminals_sizes(app)).values());
        if (sizes.reduce((sum, v) => sum + v.bytes, 0) > KEEP_BYTES) {
            terminals.trimmed_at = Date.now();
            await parts_drop(app, terminals);
        }
    }
    catch (error) {
        terminals.trimmed_at = Date.now();
        log_event(app, 'terminal_records_error', {reason: error.message});
    }
    finally {
        terminals.is_trimming = false;
    }
}

async function parts_drop(app, terminals)
{
    const parts = await token_terminals_read(app);
    const dropped = new Set();

    let bytes = parts.reduce((sum, v) => sum + v.bytes, 0);
    for (const part of parts) {
        if (bytes <= (KEEP_BYTES - ROOM_BYTES)) {
            break;
        }
        if (terminals.writing.has(part.file) === false) {
            await fs.promises.rm(part.file, {force: true});
            terminals.times_by_file.delete(part.file);
            bytes -= part.bytes;
            dropped.add(part);
        }
    }
    terminals.sizes_by_id.clear();
    for (const part of parts.filter(v => (dropped.has(v) === false))) {
        token_terminals_size_add(app, part.id, part.time, part.bytes);
    }
    log_event(app, 'terminal_records_dropped', {parts: dropped.size, bytes: Array.from(dropped).reduce((sum, v) => sum + v.bytes, 0)});
}

module.exports = token_terminals_trim;
