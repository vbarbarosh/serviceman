import config_read from './config_read.js';
import control_call from './control_call.js';

// The mounts, changed and written back whole. The list is read from the config file rather than
// from the status, so a mount written by hand goes back exactly as it was written. Answers with
// null, or with what went wrong.
async function mounts_write(change)
{
    try {
        const loaded = await config_read();
        const mounts = (JSON.parse(loaded.text).mounts || []).slice();
        change(mounts);
        await control_call('/api/v1/mounts', 'PUT', {mounts});
        return null;
    }
    catch (error) {
        return error.message;
    }
}

export default mounts_write;
