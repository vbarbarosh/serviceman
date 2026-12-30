const format_duration_ms = require('../../../helpers/format_duration_ms');
const log_event = require('./log_event');

// Shorter than this is a busy moment, and no picture of a day would show it
const SLEPT_MS = 60000;

// The computer serviceman runs on slept, or serviceman stood still for another reason: a timer
// that comes every few seconds came only now. Nothing was written for so long, and the line says
// that it was no quiet night with everything as it was.
//
//     before   when the timer came last, in ms
//     now      ms
function serviceman_slept(app, before, now)
{
    if (now - before < SLEPT_MS) {
        return;
    }
    log_event(app, 'serviceman_slept', {since: new Date(before).toISOString(), for: format_duration_ms(now - before)});
}

module.exports = serviceman_slept;
