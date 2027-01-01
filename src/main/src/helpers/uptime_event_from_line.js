const log_words_read = require('./log_words_read');

// Who writes that a service starts, runs or stops, that its machine went, that serviceman itself
// came, went or slept, and that a service was made, changed, renamed or removed
const SENDERS = [
    'config_change',
    'program_begin',
    'program_end',
    'remote_service_lost',
    'service_adopt_ok',
    'service_gone',
    'service_start_begin',
    'service_start_end_error',
    'service_start_end_ok',
    'service_stop_begin',
    'service_stop_end_error',
    'service_stop_end_ok',
    'serviceman_begin',
    'serviceman_end_ok',
    'serviceman_slept',
];
// What is kept of such a line, of all it says: a week of every service's is held in memory
const KEYS = ['service', 'instance', 'remote', 'reason', 'failures', 'how', 'since'];
// A reason is a line in a small box
const REASON_MAX = 300;
// `[time][group_uid][sender] details`
const RE_LINE = /^\[(\d{4}-\d\d-\d\dT[\d:.]+Z)\]\[([^\]]+)\]\[([^\]]+)\] ?([^]*)$/;
// `crm: new service`, `crm: definition changed`, `crm: renamed to shop`, `crm: removed, stopped`;
// a log from before says `crm: the definition changed` and `crm: removed from the config — stopped`
const RE_CHANGE = /^([^\s:]+): (?:(new) service|(?:the )?definition (changed)|(renamed) to ([^\s,]+)|(removed)(?:,| from the config|$))/;

// A line of serviceman's own log, one of these senders', as what it says of when a service ran:
// {at, group, sender}, `at` in ms, with what KEYS names where the line has it. A change of the
// config is {service, change}, change new, changed, renamed with `name`, its new one, or removed.
// null for a line that says nothing of it.
function uptime_event_from_line(line)
{
    const [, time, group, sender, words] = RE_LINE.exec(line) || [];
    if (time === undefined) {
        return null;
    }
    const head = {at: Date.parse(time), group, sender};
    const said = log_words_read(words);
    if (sender === 'config_change') {
        return change_from_words(head, said.change);
    }
    const out = Object.assign({}, head);
    for (const key of KEYS) {
        if (said[key] !== undefined) {
            out[key] = said[key];
        }
    }
    if ((out.reason !== undefined) && (out.reason.length > REASON_MAX)) {
        out.reason = `${out.reason.slice(0, REASON_MAX)}…`;
    }

    // An agent's own line of a copy calls it its slot
    if (sender.startsWith('program_') && (said.slot !== undefined)) {
        out.instance = said.slot;
    }
    return out;
}

function change_from_words(head, words)
{
    const [, service, made, changed, renamed, name, removed] = RE_CHANGE.exec(words) || [];
    return (service === undefined) ? null : Object.assign({}, head, {service, change: made || changed || renamed || removed, name});
}

uptime_event_from_line.SENDERS = SENDERS;

module.exports = uptime_event_from_line;
