const HOUR_MS = 3600000;

// What a token's hours count from one time to another, added up: {uses, changes, refused, failed,
// in, out}. An hour is counted in UTC, and falls in whole by the time it begins.
//
//     hours         as GET /api/v1/tokens/<id>/uses gives them: {'2026-12-23T15': {uses, …}}
//     from_ms, to_ms
function token_uses_sum(hours, from_ms, to_ms)
{
    const out = {uses: 0, changes: 0, refused: 0, failed: 0, in: 0, out: 0};
    for (let ms = Math.ceil(from_ms/HOUR_MS)*HOUR_MS; ms < to_ms; ms += HOUR_MS) {
        const hour = hours[new Date(ms).toISOString().slice(0, 13)];
        if (hour !== undefined) {
            for (const key of Object.keys(out)) {
                out[key] += hour[key];
            }
        }
    }
    return out;
}

export default token_uses_sum;
