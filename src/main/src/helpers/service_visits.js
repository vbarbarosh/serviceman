const log_file_of = require('./log_file_of');
const log_file_read = require('./log_file_read');
const log_words_read = require('./log_words_read');

const LIMIT = 500;
const DAY_MS = 86400000;
const AROUND_MS = 120000;
// A look asked again goes on from where it was in the log; after this long the day is read anew,
// what is older than a day by then left out
const LOOK_MS = 600000;
const LOOKS_MAX = 8;
// `[time][group_uid][sender] details`
const RE_LINE = /^\[(\d{4}-\d\d-\d\dT[\d:.]+Z)\]\[([^\]]+)\]\[([^\]]+)\] ?([^]*)$/;
// `GET /items?page=*** {"from":"…","host":"…","ip":"…"}`; a websocket's names its service after it
const RE_ASKED = /^(\S+) (\S+)(?: (\{.*\}))?(?: (\S+))?$/;
// `200 0.091s crm#1`; a websocket's end has no status
const RE_ANSWERED = /^(?:(\S+) )?(\S+) (\S+)$/;
// Said of every service at each start of serviceman; and a program's own lines, which may hold
// any word
const RE_NOT_ITS_OWN = /^(serviceman_route|.*_stdout|.*_stderr)$/;

// The lines of serviceman's own log about a service, as the Logs tab of one that prints none
// shows them: a folder of files, which serviceman answers for, or an app already running, to
// which it passes what is asked. Each visit is a line, said when its answer is over; so is what
// else the log says of the service, by its name: a new version in, no answer from it.
//
//     service   its definition
//     ask       {find, labels, around_ms}, as service_lines takes it
//     out       {lines, label_sets, total}, as service_lines gives it. A visit's labels are its
//               status, method, host and ip; its severity is ERROR for a 5xx and WARN for a 4xx
async function service_visits(app, service, ask)
{
    if (log_file_of(app, Date.now()) === null) {
        throw Object.assign(new Error('serviceman writes no log file (SERVICEMAN_LOG_DIR=none), and that is where these lines come from'), {status: 409});
    }
    const look = look_of(app, service.name, ask);
    function read() {
        return look_read(app, look);
    }
    look.reading = look.reading.then(read, read);
    await look.reading;
    const sets = new Map();
    const lines = [];
    for (const row of rows_shown(look)) {
        const set = JSON.stringify(row.labels);
        if (sets.has(set) === false) {
            sets.set(set, sets.size);
        }
        lines.push({time_ms: row.time_ms, line: row.text, stream: '', label_set: sets.get(set), severity: row.severity, subject: row.subject, group: row.group});
    }
    return {lines, label_sets: Array.from(sets.keys()).map(v => JSON.parse(v)), total: look.total};
}

// How far the log was read for one ask, kept a while: the tab asks the same every few seconds,
// and only what was written since is read then
//
//     day_ms   a moment of the day whose file is being read, `offset` the place in it
//     asked    the requests whose answer is not over, by their group: {words, why}
//     rows     the lines found, in time's order: those that may be shown and some more
function look_of(app, name, ask)
{
    const now = Date.now();
    const key = JSON.stringify([name, ask.find, ask.labels, ask.around_ms]);
    const known = app.visit_looks.get(key);
    if ((known !== undefined) && (now - known.at < LOOK_MS)) {
        return known;
    }
    const from_ms = (ask.around_ms === null) ? (now - DAY_MS) : (ask.around_ms - AROUND_MS);
    const to_ms = (ask.around_ms === null) ? Infinity : (ask.around_ms + AROUND_MS);
    const out = {at: now, name, ask, from_ms, to_ms, day_ms: from_ms, offset: 0, asked: new Map(), rows: [], total: 0, reading: Promise.resolve()};
    app.visit_looks.delete(key);
    app.visit_looks.set(key, out);
    if (app.visit_looks.size > LOOKS_MAX) {
        app.visit_looks.delete(app.visit_looks.keys().next().value);
    }
    return out;
}

// Reads on in the day it was in, then every day after it
async function look_read(app, look)
{
    function each(line) {
        line_take(look, line);
    }
    look.offset = await log_file_read(log_file_of(app, look.day_ms), look.offset, each);
    for (let next_ms = day_after(look.day_ms); next_ms <= Math.min(Date.now(), look.to_ms); next_ms = day_after(next_ms)) {
        look.day_ms = next_ms;
        look.offset = await log_file_read(log_file_of(app, next_ms), 0, each);
    }
}

// The first moment of the next day here: a day's lines are in a file of its own (log_write)
function day_after(ms)
{
    const day = new Date(ms);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

function line_take(look, line)
{
    const [, time, group, subject, words] = RE_LINE.exec(line) || [];
    if (time === undefined) {
        return;
    }
    const said = said_of(look, group, subject, words);
    const time_ms = Date.parse(time);
    if ((said === null) || (time_ms < look.from_ms) || (time_ms > look.to_ms)) {
        return;
    }
    const found = said.text.toLowerCase().includes(look.ask.find.toLowerCase());
    if ((found === false) || look.ask.labels.some(v => said.labels[v.name] !== v.value)) {
        return;
    }
    look.total++;
    look.rows.push(Object.assign({time_ms, group, subject}, said));
    if (look.rows.length > 2*LIMIT) {
        look.rows = rows_shown(look);
    }
}

// Of the lines found the newest, or those nearest to the line whose surroundings they are
function rows_shown(look)
{
    const {around_ms} = look.ask;
    if (around_ms === null) {
        return look.rows.slice(-LIMIT);
    }
    function nearer(a, b) {
        return Math.abs(a.time_ms - around_ms) - Math.abs(b.time_ms - around_ms);
    }
    return look.rows.slice().sort(nearer).slice(0, LIMIT).sort((a, b) => a.time_ms - b.time_ms);
}

// What a line of the log says of the service, {text, labels, severity}; null for one that says
// nothing of it, or not yet: a request is said once its answer is over
function said_of(look, group, subject, words)
{
    if (subject === 'request_begin') {
        look.asked.set(group, {words});
        return null;
    }
    if (subject === 'socket_begin') {
        look.asked.set(group, {words});
        const [, , , , by] = RE_ASKED.exec(words) || [];
        return is_its(look, by) ? visit_said({words}, 'socket opened', '') : null;
    }
    if ((subject === 'request_end') || (subject === 'socket_end_ok')) {
        const asked = look.asked.get(group);
        look.asked.delete(group);
        const [, status = 'socket closed', took, by] = RE_ANSWERED.exec(words) || [];
        return is_its(look, by) ? visit_said(asked, status, took) : null;
    }
    if ((words.includes(`service=${look.name}`) === false) || RE_NOT_ITS_OWN.test(subject)) {
        return null;
    }
    const fields = log_words_read(words);
    if (fields.service !== look.name) {
        return null;
    }

    // Why there was no answer to a request is said with the request
    if (((subject === 'upstream_error') || (subject === 'request_timeout')) && look.asked.has(group)) {
        look.asked.get(group).why = (subject === 'upstream_error') ? fields.reason : `no answer in ${fields.limit}`;
        return null;
    }
    const text = words.replace(new RegExp(`(^| )service=${look.name}(?= |$)`), '').trim();
    return {text: `${subject} ${text}`, labels: {}, severity: /_error$|^problem_begin$/.test(subject) ? 'ERROR' : undefined};
}

// Whether what answered, `crm` or a copy of it, `crm#1`, is the service
function is_its(look, by)
{
    return (by !== undefined) && (by.split('#')[0] === look.name);
}

// `404 GET /old.png 0.002s 192.0.2.7 from /maps.html`, and why it failed when the log says so
//
//     asked   {words, why} of the request; undefined when it came before what was read
function visit_said(asked, status, took)
{
    const [, method, address, json] = (asked === undefined) ? [] : (RE_ASKED.exec(asked.words) || []);
    const who = who_read(json);
    const words = [status, method, address, took, who.ip].filter(v => (v !== undefined) && (v !== ''));
    if (who.from) {
        words.push('from', from_said(who));
    }
    if ((asked !== undefined) && (asked.why !== undefined)) {
        words.push('·', asked.why);
    }
    const severity = /^5\d\d$/.test(status) ? 'ERROR' : (/^4\d\d$/.test(status) ? 'WARN' : undefined);
    return {text: words.join(' '), labels: {status: status.startsWith('socket') ? undefined : status, method, host: who.host, ip: who.ip}, severity};
}

// {from, host, ip} of who asked; nothing where a long address took all the room of its line
// (log_trim)
function who_read(json)
{
    try {
        return JSON.parse(json);
    }
    catch {
        return {};
    }
}

// The page it came from: a path when that is at the same host
function from_said(who)
{
    try {
        const url = new URL(who.from);
        return (url.hostname === who.host) ? `${url.pathname}${url.search}` : who.from;
    }
    catch {
        return who.from;
    }
}

module.exports = service_visits;
