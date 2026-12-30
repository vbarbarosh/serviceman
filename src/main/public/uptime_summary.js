import format_ms_short from './format_ms_short.js';
import plural from './plural.js';

// A service's days in one line: `ran 21h 40m · 34 starts, 2.1s each · 2 failed`, the time a start
// took the middle one of them all, so one that pulled its image first says nothing of the rest
//
//     spans     [{since, until, state, why, starts}], one after another (service_uptime_read)
//     ran_ms    how long it ran in them
function uptime_summary(spans, ran_ms)
{
    let starts = 0;
    let failed = 0;

    const took = [];
    for (let i = 0; i < spans.length; ++i) {
        const span = spans[i];
        const next = (i + 1 < spans.length) ? spans[i + 1] : null;
        if (span.starts !== undefined) {
            starts += span.starts;
            failed += span.starts;
        }
        if (span.state !== 'starting') {
            continue;
        }
        starts++;
        if ((next !== null) && (next.state === 'running')) {
            took.push(span.until - span.since);
        }
        if ((next !== null) && (next.state === 'failed')) {
            failed++;
        }
    }

    const parts = [(ran_ms === 0) ? 'did not run' : `ran ${format_ms_short(ran_ms)}`];
    if (took.length > 0) {
        const middle = format_ms_short(took.sort((a, b) => a - b)[Math.floor(took.length/2)]);
        parts.push(plural(starts, `# start, ${middle}`, `# starts, ${middle} each`));
    }
    else if (starts > 0) {
        parts.push(plural(starts, '# start', '# starts'));
    }
    if (failed > 0) {
        parts.push(`${failed} failed`);
    }
    return parts.join(' · ');
}

export default uptime_summary;
