import format_ms_short from './format_ms_short.js';

const MINUTE_MS = 60000;

// How long of a day something was, in hours and minutes: 21h 40m, 24h, 5m, 48s. Cut to the
// minute, never rounded up: a day with a second missing is not a whole one.
function format_hours(ms)
{
    const minutes = Math.floor(ms/MINUTE_MS);
    if (minutes === 0) {
        return format_ms_short(ms);
    }
    const parts = [[Math.floor(minutes/60), 'h'], [minutes % 60, 'm']];
    return parts.filter(v => (v[0] > 0)).map(v => v.join('')).join(' ');
}

export default format_hours;
