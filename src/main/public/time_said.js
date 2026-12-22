import clock_of from './clock_of.js';

// A time as a line says it: 14:18 today, 18 Nov 14:18 another day
function time_said(ms, now)
{
    if ((ms === null) || (ms === undefined)) {
        return 'a while';
    }
    const at = new Date(ms);
    if (at.toDateString() === new Date(now).toDateString()) {
        return clock_of(ms);
    }
    return `${at.getDate()} ${at.toLocaleString('en', {month: 'short'})} ${clock_of(ms)}`;
}

export default time_said;
