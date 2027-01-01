const log_event = require('./log_event');
const remote_call = require('./remote_call');
const remote_devices_keep = require('./remote_devices_keep');
const remote_said_refusal = require('./remote_said_refusal');

// Looks a machine's video card up, right before a program that is given one starts there: opened by
// hand a moment ago, it is in no beat yet. An agent from before the card is not asked. What the last
// beat said stands where the answer does not come: no start fails for a card.
async function remote_gpu_look(app, remote)
{
    if (remote.state.resources.gpu_nodes === undefined) {
        return;
    }
    try {
        const said = await remote_call(app, remote, 'resources');
        const odd = remote_said_refusal('resources', said);
        if (odd !== null) {
            throw new Error(`it answered in a shape that cannot be kept: ${odd}`);
        }
        remote_devices_keep(app, remote, said);
    }
    catch (error) {
        log_event(app, 'remote_gpu_look_error', {remote: remote.name, reason: error.message, then: 'taken as it was last said'});
    }
}

module.exports = remote_gpu_look;
