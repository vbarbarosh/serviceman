// Two bands of a kind this near to each other, in % of a day, are drawn as one: at the width a
// row has, a pixel is as much. A service started every minute has some thousand bands less.
const JOINED = 0.1;
const HOURS = [6, 12, 18];

// A service's last days as rows, today's last, each day this browser's own, midnight to midnight:
// an hour shorter or longer where the clock is changed in it.
//
//     spans    [{since, until, state, why}], one after another (service_uptime_read)
//     now      ms
//     count    how many days
//
//     out      [{since, until, label, title, ran_ms, spans, bands, hours}]
//                spans    those that touch the day, whole, `index` their place in `spans`
//                bands    what is drawn, {state, left, width}, in % of the day
//                hours    where 6, 12 and 18 o'clock are, in %
function uptime_days(spans, now, count)
{
    const today = new Date(now);
    const all = spans.map((v, index) => Object.assign({index}, v));
    const out = [];
    for (let i = count - 1; i >= 0; i--) {
        out.push(day_of(all, day_at(today, -i, 0), day_at(today, 1 - i, 0), HOURS.map(v => day_at(today, -i, v))));
    }
    out[out.length - 1].label = 'Today';
    return out;
}

function day_of(all, since, until, hours)
{
    const date = new Date(since);
    const spans = all.filter(v => (v.since < until) && ((v.until > since) || (v.since >= since)));
    const ran = spans.filter(v => (v.state === 'running')).map(v => Math.min(v.until, until) - Math.max(v.since, since));
    return {
        since,
        until,
        label: `${date.toLocaleString('en', {weekday: 'short'})} ${date.getDate()}`,
        title: `${date.toLocaleString('en', {weekday: 'long'})} ${date.getDate()} ${date.toLocaleString('en', {month: 'long'})}`,
        ran_ms: ran.reduce((sum, v) => sum + v, 0),
        spans,
        bands: bands_of(spans, since, until),
        hours: hours.map(v => share_of(v, since, until)),
    };
}

function bands_of(spans, since, until)
{
    const last_by_state = {};
    const out = [];
    for (const span of spans) {
        const left = share_of(Math.max(span.since, since), since, until);
        const width = share_of(Math.min(span.until, until), since, until) - left;
        const last = last_by_state[span.state];
        if ((last !== undefined) && (left - last.left - last.width < JOINED)) {
            last.width = left + width - last.left;
            continue;
        }
        last_by_state[span.state] = {state: span.state, left, width};
        out.push(last_by_state[span.state]);
    }
    return out;
}

function share_of(at, since, until)
{
    return (at - since)/(until - since)*100;
}

function day_at(today, days, hour)
{
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, hour).getTime();
}

export default uptime_days;
