// A time as the page says it: 11:02 today, 18 Nov 11:02 another day. An hour alone is read as one
// of today, and a machine may have been away for a week.
//
//     now    the time now, in ms
function clock_of(ms, now = Date.now())
{
    const at = new Date(ms);
    const clock = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    if (at.toDateString() === new Date(now).toDateString()) {
        return clock;
    }
    return `${at.getDate()} ${at.toLocaleString('en', {month: 'short'})} ${clock}`;
}

export default clock_of;
