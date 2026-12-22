import format_ms from './format_ms.js';

// How far a run of a load test has got; now is serviceman's clock
function load_run_live_said(run, now)
{
    if (run.phase === 'waking') {
        return `waking ${run.service}, ${format_ms(now - run.started_at)} so far`;
    }
    if (run.live === null) {
        return 'starting k6 — the first run pulls grafana/k6';
    }
    const rate = (run.live.ms === 0) ? 0 : Math.round(run.live.done/(run.live.ms/1000));
    return `${format_ms(run.live.ms)} of ${run.duration} · ${run.live.vus} users · ${run.live.done.toLocaleString()} answers · ${rate.toLocaleString()}/s`;
}

export default load_run_live_said;
