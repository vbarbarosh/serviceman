const control_tokens_read = require('../helpers/control_tokens_read');
const log_file_of = require('../helpers/log_file_of');
const path = require('path');
const route_param = require('../helpers/route_param');
const send_json = require('../helpers/send_json');
const token_use_id = require('../helpers/token_use_id');
const token_use_ms = require('../helpers/token_use_ms');
const token_use_read = require('../helpers/token_use_read');
const token_uses_dir = require('../helpers/token_uses_dir');
const token_uses_files = require('../helpers/token_uses_files');
const token_uses_locked = require('../helpers/token_uses_locked');
const token_uses_of = require('../helpers/token_uses_of');
const token_uses_read = require('../helpers/token_uses_read');
const token_uses_retired = require('../helpers/token_uses_retired');

const RE_USES = /^\/api\/v1\/tokens\/([0-9a-f]+)\/uses(?:\/([^/]+))?$/;
const SHOWS = ['all', 'changes', 'refused', 'failed'];
const LIMIT_MAX = 200;
// The last moment a Date can say
const MS_MAX = 8.64e15;

// GET /api/v1/tokens/<id>/uses (query)    what the token was used for, the newest first:
//                                         {rows, before, looked_ms} (token_uses_read), counts,
//                                         its uses by hour (token_uses_counts_read), and kept,
//                                         {dir, bytes, since_ms}, where its lines are
//     before, limit                       a page of it, before as the last answer gave it; 0 for
//                                         no rows, the counts alone
//     from, to                            the time looked at, in ms
//     hours_from                          the counts of the hours from this time on, in ms, for a
//                                         page that has those before them: a year of them all is
//                                         most of a megabyte
//     show, find                          which uses
//     each, tz                            1 for a row for each: else the same ones of a day are
//                                         added up, a day of the time zone tz (Europe/London),
//                                         serviceman's own when not said
// GET /api/v1/tokens/<id>/uses/<use>      one of them, and log, the file of serviceman's own log
//                                         its lines are in: {use, log}
//
// True when the request was one of these. The owner's alone, checked before this: a token does
// not read its own history either.
async function handle_token_uses(app, req, res, url)
{
    const found = RE_USES.exec(url.pathname);
    if ((found === null) || (req.method !== 'GET')) {
        return false;
    }
    const id = found[1];
    const is_known = control_tokens_read(app).some(v => (v.id === id)) || (await token_uses_retired(app)).some(v => (v.id === id));
    if (is_known === false) {
        send_json(res, 404, {error: `no token ${id}`});
        return true;
    }
    if (found[2] !== undefined) {
        await use_send(app, res, id, route_param(found[2]));
        return true;
    }
    const asked = asked_from_query(url.searchParams);
    if (asked === null) {
        send_json(res, 400, {error: `show is one of ${SHOWS.join(', ')}, before the id of a use, limit a number up to ${LIMIT_MAX}, from, to and hours_from times in ms, tz a time zone`});
        return true;
    }
    const read = (asked.limit === 0) ? {rows: [], before: null, looked_ms: null} : await token_uses_read(app, id, asked);
    const uses = token_uses_of(app, id);
    const files = await token_uses_locked(uses, () => token_uses_files(app, id, uses));
    send_json(res, 200, Object.assign(read, {
        counts: counts_from(uses.counts, asked.hours_from),
        kept: {dir: place_said(app, token_uses_dir(app, id)), bytes: files.reduce((sum, v) => sum + v.bytes, 0), since_ms: (files.length === 0) ? null : token_use_ms(files[0].time)},
    }));
    return true;
}

function counts_from(counts, ms)
{
    if (ms === null) {
        return counts;
    }
    const first = new Date(ms).toISOString().slice(0, 13);
    return {used_at: counts.used_at, hours: Object.fromEntries(Object.entries(counts.hours).filter(v => (v[0] >= first)))};
}

async function use_send(app, res, id, use_id)
{
    const use = token_use_id.RE.test(use_id) ? await token_use_read(app, id, use_id) : null;
    if (use === null) {
        send_json(res, 404, {error: `no use ${use_id} in the history of this token, or no longer`});
        return;
    }
    const log = log_file_of(app, use.at);
    send_json(res, 200, {use, log: (log === null) ? null : place_said(app, log)});
}

// A file or a folder as a person at serviceman's own folder types it: data/logs/20261223.log;
// one that is somewhere else, whole
function place_said(app, full)
{
    const place = path.relative(path.dirname(app.state_dir), full);
    return place.startsWith('..') ? full : place;
}

// What is asked of a history, or null for what no history can answer
function asked_from_query(query)
{
    const limit = number_from_query(query, 'limit', 50);
    const from_ms = number_from_query(query, 'from', null);
    const to_ms = number_from_query(query, 'to', null);
    const hours_from = number_from_query(query, 'hours_from', null);
    const [before, show] = [query.get('before'), query.has('show') ? query.get('show') : 'all'];
    const tz = query.has('tz') ? query.get('tz') : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const is_fine = [limit, from_ms, to_ms, hours_from].every(v => ((v === null) || (Number.isSafeInteger(v) && (v >= 0) && (v <= MS_MAX)))) && (limit <= LIMIT_MAX) && is_time_zone(tz);
    if ((is_fine === false) || (SHOWS.includes(show) === false) || ((before !== null) && (token_use_id.RE.test(before) === false))) {
        return null;
    }
    return {before, from_ms, to_ms, show, find: query.has('find') ? query.get('find') : '', each: (query.get('each') === '1'), tz, limit, hours_from};
}

function is_time_zone(tz)
{
    try {
        return (tz !== '') && (new Intl.DateTimeFormat('en', {timeZone: tz}) !== null);
    }
    catch {
        return false;
    }
}

function number_from_query(query, name, fallback)
{
    return query.has(name) ? Number(query.get(name)) : fallback;
}

module.exports = handle_token_uses;
