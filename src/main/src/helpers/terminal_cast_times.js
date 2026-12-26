const terminal_cast_lines = require('./terminal_cast_lines');
const token_terminals_of = require('./token_terminals_of');

// What an event of a recording begins with: its time in seconds (terminal_cast_begin)
const RE_EVENT = /^\[(\d+\.\d+),/;

// The times of a part of a recording, in ms from its beginning: {to_ms, waits}, `to_ms` that of
// its last event, and `waits` the [from, to] between two events further apart than `wait_ms`, or
// before the first. A terminal joined for days with a program that redraws has hundreds of
// parts, each unpacked whole for this, so what was found is held for as long as the part is no
// longer than it was.
//
//     part   {file, bytes}, as token_terminals_read gives it
async function terminal_cast_times(app, part, wait_ms)
{
    const held = token_terminals_of(app).times_by_file.get(part.file);
    if ((held !== undefined) && (held.bytes === part.bytes)) {
        return held.times;
    }
    return times_read(app, part, wait_ms);
}

async function times_read(app, part, wait_ms)
{
    let to_ms = 0;

    const waits = [];
    for (const line of await terminal_cast_lines(part.file)) {
        const found = RE_EVENT.exec(line);
        if (found !== null) {
            const at_ms = Math.round(Number(found[1])*1000);
            if ((at_ms - to_ms) > wait_ms) {
                waits.push([to_ms, at_ms]);
            }
            to_ms = at_ms;
        }
    }
    const out = {to_ms, waits};
    token_terminals_of(app).times_by_file.set(part.file, {bytes: part.bytes, times: out});
    return out;
}

module.exports = terminal_cast_times;
