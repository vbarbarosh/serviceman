import format_ms from './format_ms.js';
import machine_is_new from './machine_is_new.js';

// A machine's state in a few words beside its name: online with its round trip, not answering
// with how long its calls have waited, offline, or not connected yet for one only named so far
function remote_state_text(remote)
{
    if (remote.phase !== 'online') {
        return machine_is_new(remote) ? 'not connected yet' : 'offline';
    }
    if ((remote.unanswered !== null) && (remote.unanswered !== undefined)) {
        return `not answering · ${format_ms(remote.unanswered.ms)}`;
    }
    return `online · ${(remote.latency_ms === null) ? '…' : `${remote.latency_ms}ms`}`;
}

export default remote_state_text;
