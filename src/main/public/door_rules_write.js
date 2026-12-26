import config_entry from './config_entry.js';
import control_call from './control_call.js';

// The names one machine's door answers, changed and written back. The whole entry is read and
// written back, so a token or a tag the caller knows nothing about goes back exactly as it was.
// Answers with null, or with what went wrong.
async function door_rules_write(name, change)
{
    try {
        const found = (await config_entry('remotes', name)).entry;
        const inbound = Object.assign({}, found.inbound);
        change(inbound);
        const remote = Object.assign({}, found, {inbound});
        if (Object.keys(inbound).length === 0) {
            delete remote.inbound;
        }
        await control_call(`/api/v1/remotes/${encodeURIComponent(name)}`, 'PUT', {remote});
        return null;
    }
    catch (error) {
        return error.message;
    }
}

export default door_rules_write;
