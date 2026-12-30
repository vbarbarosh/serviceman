const fs = require('fs');
const log_file_find = require('./log_file_find');
const log_file_of = require('./log_file_of');
const log_flushed = require('./log_flushed');
const path = require('path');
const uptime_event_from_line = require('./uptime_event_from_line');

const DAY_MS = 86400000;
const RE_DAY = /^\d{8}\.log$/;
// The time of a line, where the line begins
const RE_TIMES = /^\[(\d{4}-\d\d-\d\dT[\d:.]+Z)\]\[/gm;
// How much of a file is read for the line above a place in it: a line is 2 KB at the most
const ABOVE_BYTES = 65536;

// What serviceman's own log says of when its services ran, from the day `since` is in on: the
// events of them all, in order (uptime_event_from_line). A day's file is read once and its events
// kept in memory (app.uptime_days); the one still written is read on from where it was. A start
// of serviceman has `before_ms` too, the time of the last line of the one before it: the last
// sign of that one, killed or not; null when there was none.
//
//     since   ms, DAYS_MAX days ago at the most
//     out     {events, known_since}: when the log begins, in ms, or null when it began before the
//             day `since` is in
async function uptime_events_read(app, since)
{
    // One reading at a time: two would read on from the same place, and have every line twice
    function read() {
        return days_read(app, since);
    }
    app.uptime_reading = app.uptime_reading.then(read, read);
    return app.uptime_reading;
}

uptime_events_read.DAYS_MAX = 8;

async function days_read(app, since)
{
    await log_flushed(app);
    const names = await day_names(app.file_log.dir);
    const first = path.basename(log_file_of(app, since));
    const oldest = path.basename(log_file_of(app, Date.now() - (uptime_events_read.DAYS_MAX + 1)*DAY_MS));
    for (const name of Array.from(app.uptime_days.keys()).filter(v => (v < oldest))) {
        app.uptime_days.delete(name);
    }
    const days = [];
    for (const name of names.filter(v => (v >= first))) {
        days.push(await day_read(app, names, name));
    }
    const is_whole = (names.length > 0) && (names[0] < first);
    return {
        events: days.flatMap(v => v.events),
        known_since: is_whole ? null : ((days.length === 0) ? Date.now() : days[0].begins),
    };
}

// The names of the daily files there are, the oldest first
async function day_names(dir)
{
    const names = await fs.promises.readdir(dir);
    return names.filter(v => RE_DAY.test(v)).sort();
}

// A day as far as its file goes now: {offset, begins, events}, offset how far it was read, begins
// the time of its first line
async function day_read(app, names, name)
{
    const file = path.join(app.file_log.dir, name);
    const day = app.uptime_days.get(name) || {offset: 0, begins: null, events: []};
    const found = [];
    const begun = [];
    const offset = await log_file_find(file, day.offset, uptime_event_from_line.SENDERS, function (line, at) {
        const event = uptime_event_from_line(line);
        if (event === null) {
            return;
        }
        found.push(event);
        if (event.sender === 'serviceman_begin') {
            begun.push({event, at});
        }
    });
    for (const {event, at} of begun) {
        event.before_ms = await time_above(file, at, event.group);
        for (let i = names.indexOf(name) - 1; (event.before_ms === null) && (i >= 0); i--) {
            event.before_ms = await time_above(path.join(app.file_log.dir, names[i]), null, null);
        }
    }
    if (day.begins === null) {
        day.begins = await time_first(file);
    }
    day.offset = offset;
    day.events = day.events.concat(found);
    app.uptime_days.set(name, day);
    return day;
}

// The time of the last line above a place in a file, `at`, null for its end, in ms; null for none.
// `group` is of the serviceman whose first lines end there: they are its own, and the line
// looked for stands above them. Cut short by a power cut, that line has them right behind it.
async function time_above(file, at, group)
{
    const text = await text_read(file, at);
    const own_at = (group === null) ? -1 : text.lastIndexOf(`][${group}][group_spawn]`);
    const above = (own_at === -1) ? text : text.slice(0, own_at);
    const times = Array.from(above.matchAll(RE_TIMES));
    return (times.length === 0) ? null : Date.parse(times[times.length - 1][1]);
}

// The time of the first line of a file, in ms; now for a file with none yet
async function time_first(file)
{
    const [time] = Array.from((await text_read(file, ABOVE_BYTES)).matchAll(RE_TIMES));
    return (time === undefined) ? Date.now() : Date.parse(time[1]);
}

// What a file has right above a place in it, null for its end
async function text_read(file, at)
{
    const handle = await fs.promises.open(file);
    try {
        const {size} = await handle.stat();
        const above = (at === null) ? size : Math.min(at, size);
        const bytes = Buffer.alloc(Math.min(ABOVE_BYTES, above));
        await handle.read(bytes, 0, bytes.length, above - bytes.length);
        return bytes.toString('latin1');
    }
    finally {
        await handle.close();
    }
}

module.exports = uptime_events_read;
