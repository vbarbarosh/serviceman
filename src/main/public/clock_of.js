// A time as the page says it: 11:02 today, 18 Nov 11:02 another day. An hour alone is read as one
// of today, and a machine may have been away for a week.
//
//     at         ms, or an ISO string
//     now        the time now, in ms
//     seconds    true for 11:02:07, where more than one comes in a minute
function clock_of(at, now = Date.now(), {seconds = false} = {})
{
    const date = new Date(at);
    const clock = date.toTimeString().slice(0, seconds ? 8 : 5);
    if (date.toDateString() === new Date(now).toDateString()) {
        return clock;
    }
    return `${date.getDate()} ${date.toLocaleString('en', {month: 'short'})} ${clock}`;
}

export default clock_of;
