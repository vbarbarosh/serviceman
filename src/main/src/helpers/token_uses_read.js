const crypto = require('crypto');
const day_begin_ms = require('./day_begin_ms');
const route_param = require('./route_param');
const token_use_is_change = require('./token_use_is_change');
const token_use_outcome = require('./token_use_outcome');
const token_use_time_from_ms = require('./token_use_time_from_ms');
const token_use_view = require('./token_use_view');
const token_uses_file_read = require('./token_uses_file_read');
const token_uses_files = require('./token_uses_files');
const token_uses_flush = require('./token_uses_flush');
const token_uses_locked = require('./token_uses_locked');
const token_uses_of = require('./token_uses_of');

// One question looks through files for this long, then answers with what it found and how far
// back it looked, for the next one to go on from there
const LOOK_MS = 300;
// A use falls in with the same one of its day among the last rows made or added to, when it was
// at most this long before the oldest of them: a program that asks after three machines every ten
// seconds is three rows a day, however long it goes on
const SAME_ROWS = 20;
const SAME_GAP_MS = 10*60*1000;
// One that took longer has a length of its own to say, and so a row of its own
const SAME_UNDER_MS = 1000;
// Of the hash that says two rows are of the same: 64 bits tell any two of a history apart
const KEY_LETTERS = 16;

// The uses in a token's history, the newest first, as the page's rows: each one a use
// (token_use_view) with `times`, how many of the same it stands for, `since`, when the oldest of
// them was, and `same`, what would still have been added to it, had the answer not ended:
// {key, from_ms}, the uses of that key from that time on; null for a row that stands alone. The
// page adds the next answer's rows by it (token_uses_joined).
//
//     asked   {before, from_ms, to_ms, show, find, each, tz, limit}
//             before           the id to go on from, as the last answer gave it, or null
//             from_ms, to_ms   the time looked at, null for no end
//             show             all, changes, refused or failed
//             find             words, all of them in the use somewhere; '' for none
//             each             true for a row for each, however alike
//             tz               the time zone of the reader, whose days no row goes over
//             limit            the most rows
//
// Answers {rows, before, looked_ms}: before null once there is nothing older, else what to ask
// the next rows with; looked_ms how far back it looked
async function token_uses_read(app, id, asked)
{
    const uses = token_uses_of(app, id);
    await token_uses_flush(app, id);
    return token_uses_locked(uses, async function () {
        const files = (await token_uses_files(app, id, uses)).slice().reverse();
        return files_look(app, id, files, asked);
    });
}

async function files_look(app, id, files, asked)
{
    // When the day of the uses looked at began, in ms and as an id begins, and the oldest of
    // them so far: what the next answer goes on from
    let day_ms = null;
    let day_id = null;
    let last = null;

    const time0 = Date.now();
    const words = asked.find.toLowerCase().split(/\s+/).filter(v => (v !== ''));
    const from = (asked.from_ms === null) ? '' : token_use_time_from_ms(asked.from_ms);
    const to = (asked.to_ms === null) ? null : token_use_time_from_ms(asked.to_ms);
    const end = ((asked.before === null) || ((to !== null) && (to < asked.before))) ? to : asked.before;
    const rows = [];
    const row_by_same = new Map();
    for (let i = 0, ii = files.length; i < ii; ++i) {
        // Everything in it was after what is looked at; only the oldest file of all may hold a
        // use from before it was begun
        if ((end !== null) && (files[i].time >= end) && (i < (ii - 1))) {
            continue;
        }

        // The file after it was begun before what is looked at, so this one is older still
        if ((i > 0) && (files[i - 1].time <= from)) {
            break;
        }
        for (const use of await token_uses_file_read(app, id, files[i])) {
            if (((end !== null) && (use.id >= end)) || (use.id < from)) {
                continue;
            }
            if ((day_id === null) || (use.id < day_id)) {
                day_ms = day_begin_ms(Date.parse(use.at), asked.tz);
                day_id = token_use_time_from_ms(day_ms);
            }
            if (is_shown(app, use, asked.show, words) && (row_add(app, rows, row_by_same, use, asked, day_ms) === false)) {
                return {rows, before: last.id, looked_ms: Date.parse(last.at)};
            }
            last = use;
        }
        if ((last !== null) && ((Date.now() - time0) >= LOOK_MS) && (i < (ii - 1))) {
            return {rows, before: last.id, looked_ms: Date.parse(last.at)};
        }
    }
    return {rows, before: null, looked_ms: null};
}

// Adds a use to the row of the same one, or as a row of its own; false when there is no room
// for one more
function row_add(app, rows, row_by_same, use, asked, day_ms)
{
    const same = (asked.each || (use.ms === undefined) || (use.ms >= SAME_UNDER_MS)) ? null : JSON.stringify([use.method, use.path, use.asked, use.status, use.error, use.cut, use.from, use.agent]);
    const row = (same === null) ? undefined : row_by_same.get(same);
    const at_ms = Date.parse(use.at);
    const from_ms = Math.max(day_ms, at_ms - SAME_GAP_MS);
    if ((row !== undefined) && (at_ms >= row.same.from_ms)) {
        row.times += 1;
        row.since = use.at;
        row.same.from_ms = from_ms;
        row_keep(row_by_same, same, row);
        return true;
    }
    if (rows.length >= asked.limit) {
        return false;
    }
    const added = Object.assign(token_use_view(app, use), {times: 1, since: use.at, same: null});
    rows.push(added);
    if (same !== null) {
        added.same = {key: crypto.createHash('sha256').update(same).digest('hex').slice(0, KEY_LETTERS), from_ms};
        row_keep(row_by_same, same, added);
    }
    return true;
}

// The row last in the table, as the one last added to, and the oldest one past SAME_ROWS out
function row_keep(row_by_same, same, row)
{
    row_by_same.delete(same);
    row_by_same.set(same, row);
    if (row_by_same.size > SAME_ROWS) {
        row_by_same.delete(row_by_same.keys().next().value);
    }
}

function is_shown(app, use, show, words)
{
    if (show === 'changes') {
        if (token_use_is_change(use) === false) {
            return false;
        }
    }
    else if ((show !== 'all') && (token_use_outcome(use) !== show)) {
        return false;
    }
    if (words.length === 0) {
        return true;
    }
    const view = token_use_view(app, use);
    const text = [view.did, view.what, view.method, route_param(view.path), (view.asked === null) ? '' : JSON.stringify(view.asked), view.status, view.error, view.cut, view.remote, view.from, view.agent, view.group].join(' ').toLowerCase();
    return words.every(v => text.includes(v));
}

module.exports = token_uses_read;
