// How long an answer took: tenths under ten milliseconds, whole ones past that, — when no
// answer was timed
function answer_ms_said(ms)
{
    if (ms === null) {
        return '—';
    }
    return (ms < 10) ? `${ms.toFixed(1)} ms` : `${Math.round(ms).toLocaleString()} ms`;
}

export default answer_ms_said;
