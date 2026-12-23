const DAY_MS = 24*3600*1000;

// When the day that `ms` is in began, in ms, by the clocks of a time zone: on the days they are
// changed too, 23 or 25 hours long
//
//     day_begin_ms(Date.parse('2026-12-23T15:41:07.123Z'), 'Europe/London')    // 2026-12-23T00:00:00.000Z
//
// Throws a RangeError for a time zone there is none of.
function day_begin_ms(ms, tz)
{
    const format = new Intl.DateTimeFormat('en-GB', {timeZone: tz, hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric'});
    const near = ms - since_midnight_ms(format, ms);
    const off = since_midnight_ms(format, near);
    return (off > DAY_MS/2) ? near + DAY_MS - off : near - off;
}

function since_midnight_ms(format, ms)
{
    const [hour, minute, second] = format.format(ms).split(':').map(Number);
    return ((hour*60 + minute)*60 + second)*1000 + (ms % 1000);
}

module.exports = day_begin_ms;
