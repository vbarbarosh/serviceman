import config_read from './config_read.js';
import control_call from './control_call.js';

// The forwards, changed and written back whole. The list is read from the config file rather
// than from the status, so a forward written by hand goes back exactly as it was written.
// Answers with null, or with what went wrong.
async function forwards_write(change)
{
    try {
        const loaded = await config_read();
        const forwards = (JSON.parse(loaded.text).forwards || []).slice();
        change(forwards);
        await control_call('/api/v1/forwards', 'PUT', {forwards});
        return null;
    }
    catch (error) {
        return error.message;
    }
}

export default forwards_write;
