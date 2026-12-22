// How a run of a load test stands, in a word or two, and its pill's tone: {text, tone}
function load_run_said(run)
{
    const text = {waking: 'waking the service', running: 'running', stopping: 'stopping', passed: 'passed', failed: 'failed', stopped: 'stopped', error: 'did not run'}[run.phase] || run.phase;
    if (run.phase === 'passed') {
        return {text, tone: 'run'};
    }
    if ((run.phase === 'failed') || (run.phase === 'error')) {
        return {text, tone: 'bad'};
    }
    return {text, tone: (run.ended_at === null) ? 'busy' : 'idle'};
}

export default load_run_said;
