const terminal_cast_times = require('./terminal_cast_times');
const token_line_said = require('./token_line_said');
const token_lines_read = require('./token_lines_read');
const token_terminals_read = require('./token_terminals_read');
const token_use_ms = require('./token_use_ms');

// A wait longer than this is shortened to it for whoever watches with the waits shortened
const WAIT_MAX_MS = 2000;
// So many parts are unpacked at once
const READ_AT_ONCE = 4;

// What there is of the recording of the terminal the use `use_id` joined, without what it
// showed, or null when there is none of it:
//
//     {begins_ms, bytes, wait_ms, parts, lines}
//     wait_ms  WAIT_MAX_MS
//     parts    {part, from_ms, to_ms, from_short_ms, to_short_ms, bytes}, the oldest first: `part`
//              its name, and from when to when it goes, in ms from the beginning of the first;
//              *_short_ms the same with every wait longer than WAIT_MAX_MS shortened to it
//     lines    {id, at, what, ms, short_ms}, those entered, the oldest first: `what` the line in
//              words (token_line_said), and the moment of it, null for one in a part that is gone
async function token_recording_read(app, id, use_id)
{
    let to_ms = 0;

    const files = (await token_terminals_read(app, id)).filter(v => (v.use_id === use_id));
    const entered = await token_lines_read(app, id, use_id);
    if (files.length === 0) {
        return null;
    }
    const begins_ms = token_use_ms(files[0].time);
    const parts = [];
    const waits = [];
    for (const {file, times} of await times_read(app, files)) {
        const from_ms = Math.max(to_ms, token_use_ms(file.time) - begins_ms);
        waits.push([to_ms, from_ms], ...times.waits.map(v => v.map(vv => (from_ms + vv))));
        to_ms = from_ms + times.to_ms;
        parts.push({part: file.time, from_ms, to_ms, bytes: file.bytes});
    }
    waits.push([to_ms, Infinity]);
    const part_clock = short_clock(waits);
    const line_clock = short_clock(waits);
    return {
        begins_ms,
        bytes: files.reduce((sum, v) => sum + v.bytes, 0),
        wait_ms: WAIT_MAX_MS,
        parts: parts.map(v => Object.assign(v, {from_short_ms: part_clock(v.from_ms), to_short_ms: part_clock(v.to_ms)})),
        lines: entered.map(function (line) {
            const ms = Date.parse(line.at) - begins_ms;
            const at = (ms < 0) ? {ms: null, short_ms: null} : {ms, short_ms: line_clock(ms)};
            return Object.assign({id: line.id, at: line.at, what: token_line_said(line.typed)}, at);
        }),
    };
}

// The times of every part, {file, times}, some of them read at once
async function times_read(app, files)
{
    const out = [];
    for (let i = 0; i < files.length; i += READ_AT_ONCE) {
        out.push(...await Promise.all(files.slice(i, i + READ_AT_ONCE).map(async v => ({file: v, times: await terminal_cast_times(app, v, WAIT_MAX_MS)}))));
    }
    return out;
}

// The time with every one of `waits` shortened to WAIT_MAX_MS, for moments asked one after
// another, none before the one asked last
function short_clock(waits)
{
    let next = 0;
    let cut_ms = 0;
    return function (ms) {
        for (; waits[next][1] <= ms; ++next) {
            cut_ms += Math.max(0, waits[next][1] - waits[next][0] - WAIT_MAX_MS);
        }
        return ms - cut_ms - Math.max(0, ms - waits[next][0] - WAIT_MAX_MS);
    };
}

module.exports = token_recording_read;
