const log_file_of = require('./log_file_of');
const service_uptime_spans = require('./service_uptime_spans');
const services_held = require('./services_held');
const uptime_events_read = require('./uptime_events_read');

const DAY_MS = 86400000;

// When a service ran, slept, failed or was away since a time, in spans up to now, from the lines
// serviceman's own log has of it anyway: nothing is kept for it, and the past is there from the
// first day. The log says it whole, the state in memory how it stands now (service_uptime_spans).
//
//     since   ms; more than uptime_events_read.DAYS_MAX days ago is that many
//     out     {since, until, spans: [{since, until, state, why}]}, until now
//
// Throws, with a status, for a service nothing starts or stops, and where no log is written.
async function service_uptime_read(app, name, since)
{
    if (log_file_of(app, Date.now()) === null) {
        throw Object.assign(new Error('serviceman writes no log file (SERVICEMAN_LOG_DIR=none), and that is where this comes from: nothing is known'), {status: 409});
    }
    const from = Math.max(since, Date.now() - uptime_events_read.DAYS_MAX*DAY_MS);
    const {events, known_since} = await uptime_events_read(app, from);

    // Saved anew or removed while the log was read: it is as it stands now
    const service = app.service_by_name[name];
    if (service === undefined) {
        throw Object.assign(new Error(`no service named ${JSON.stringify(name)}`), {status: 404});
    }
    const until = Date.now();
    const spans = service_uptime_spans(events, {
        name,
        since: from,
        until,
        known_since,
        rest: {state: (service.policy.start === 'always') ? 'stopped' : 'asleep', why: ''},
        copies: service.state.instances,
        held: services_held(app).has(name),
    });
    return {since: from, until, spans};
}

module.exports = service_uptime_read;
