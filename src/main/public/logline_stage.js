// Where one machine's sending to Logline stands: a word or two for the pill, and why, '' where the
// pill says it all
function logline_stage(view)
{
    const logline = view.logline;
    const machine = view.machine;
    if (logline.logs === 'off') {
        return {pill: '', text: 'Off', detail: ''};
    }
    if (logline.endpoint === null) {
        return {pill: 'failed', text: 'No Logline', detail: 'Logline is not set up'};
    }
    if (view.phase !== 'online') {
        return {pill: '', text: 'Offline', detail: 'Starts when connected'};
    }
    if ((machine !== null) && (machine.can !== null) && (machine.can.includes('logline') === false)) {
        return {pill: 'failed', text: 'Agent too old', detail: 'Update the agent'};
    }
    if (logline.error !== null) {
        return {pill: 'failed', text: 'Failed', detail: 'Retried every minute'};
    }
    if (logline.floor === null) {
        return {pill: 'starting', text: 'Configuring…', detail: ''};
    }
    const status = logline.status;
    if ((status === null) || (status.collecting === false)) {
        return {pill: 'starting', text: 'On', detail: 'Not collecting'};
    }
    if ((status.last_answer !== null) && (status.last_answer !== 'ok')) {
        return {pill: 'failed', text: 'Held', detail: `Logline: ${status.last_answer}, retrying`};
    }
    if (status.waiting.lines > 0) {
        return {pill: 'starting', text: 'Catching up', detail: 'Sending queued lines'};
    }
    return {pill: 'running', text: 'Active', detail: 'All lines sent'};
}

export default logline_stage;
