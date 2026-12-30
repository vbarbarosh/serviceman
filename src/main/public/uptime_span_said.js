import clock_of from './clock_of.js';
import format_ms_short from './format_ms_short.js';

// Under this a span says its seconds too
const SECONDS_MS = 60000;
const WHY_ENDED = 'it ended by itself';

// What was then, in the words of the box over a service's days: {when, said},
// `10:02 – 10:24` and `ran 22m · slept: idle for 10m`. A run says how it ended, by what came
// after it.
//
//     spans     [{since, until, state, why}], one after another (service_uptime_read)
//     index     which of them
//     day       the day it is looked at on, {since, until} (uptime_days): times of others say
//               their day
//     since     where what is known of them is cut off: one from there may have begun before
function uptime_span_said(spans, index, day, since)
{
    const span = spans[index];
    const is_now = (index === spans.length - 1);
    const is_cut = (span.since === since);
    const took = format_ms_short(span.until - span.since);
    const has_seconds = (span.until - span.since < SECONDS_MS);
    const from = `${is_cut ? 'before ' : ''}${time_said(span.since, day, has_seconds)}`;
    const to = is_now ? 'now' : time_said(span.until, day, has_seconds);
    if (span.state === 'unknown') {
        return {when: `until ${to}`, said: 'not known: serviceman\'s log begins then'};
    }
    return {when: `${from} – ${to}`, said: said_of(span, is_now ? null : spans[index + 1], `${is_cut ? 'over ' : ''}${took}`)};
}

// `next` is what came after it, null for what is so now
function said_of(span, next, took)
{
    const {state, why, starts} = span;
    switch (state) {
    case 'running':
        return (next === null) ? `running for ${took}` : `ran ${took} · ${end_said(next)}`;
    case 'starting':
        if (next === null) {
            return `starting for ${took}`;
        }
        return (next.state === 'running') ? `started in ${took}` : `was starting for ${took} · ${end_said(next)}`;
    case 'asleep':
        return joined([(next === null) ? `asleep for ${took}` : `slept ${took}`, why]);
    case 'stopped':
        return joined((why === 'by hand') ? [`stopped by hand ${took}`] : [`stopped ${took}`, why]);
    case 'failed':
        return joined([(starts === undefined) ? `failed, down ${took}` : `${starts} starts failed, down ${took}`, why]);
    case 'away':
        return `${(why === '') ? 'its machine' : why} was away ${took}`;
    default:
        return joined([`serviceman was off ${took}`, why]);
    }
}

// How a run ended, by the state after it
function end_said({state, why})
{
    if (why.startsWith(WHY_ENDED)) {
        return why;
    }
    const words = {asleep: 'slept', stopped: (why === 'by hand') ? 'stopped by hand' : 'stopped', failed: 'failed'}[state];
    if (words !== undefined) {
        return ((why === '') || (why === 'by hand')) ? words : `${words}: ${why}`;
    }
    return {running: 'came up', starting: 'then started anew', away: `then ${why || 'its machine'} was away`, off: 'then serviceman was off'}[state] ?? '';
}

function joined(parts)
{
    return parts.filter(v => (v !== '')).join(' · ');
}

// The end of the day is its 24:00, not the next one's 00:00
function time_said(at, day, seconds)
{
    return (at === day.until) ? '24:00' : clock_of(at, day.since, {seconds});
}

export default uptime_span_said;
