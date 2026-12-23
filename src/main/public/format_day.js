// A day as a heading of what happened on it: Today, Yesterday, Monday 21 December, with the year
// when it is another one
//
//     at     ms, or an ISO string: any time of that day, here
//     now    the time now, in ms
function format_day(at, now = Date.now())
{
    const date = new Date(at);
    const today = new Date(now);
    if (date.toDateString() === today.toDateString()) {
        return 'Today';
    }
    if (date.toDateString() === new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).toDateString()) {
        return 'Yesterday';
    }
    const year = (date.getFullYear() === today.getFullYear()) ? '' : ` ${date.getFullYear()}`;
    return `${date.toLocaleString('en', {weekday: 'long'})} ${date.getDate()} ${date.toLocaleString('en', {month: 'long'})}${year}`;
}

export default format_day;
