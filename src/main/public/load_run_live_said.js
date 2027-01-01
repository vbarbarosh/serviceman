import format_ms from './format_ms.js';

// How far a run of a load test has got; now is serviceman's clock
function load_run_live_said(run, now)
{
    if (run.phase === 'waking') {
        return `Starting ${run.service}, ${format_ms(now - run.started_at)}`;
    }
    if (run.live === null) {
        return 'Starting k6';
    }
    return `${format_ms(run.live.ms)} of ${run.duration}`;
}

export default load_run_live_said;
