import control_call from './control_call.js';

// The words of the button that asks for each
const LABELS = {start: 'Start', stop: 'Stop', restart: 'Restart', update: 'Fetch again', pull: 'Pull the image again'};

// A service asked to start, stop, restart, update or pull its image: '' once serviceman took it
// on, or why it did not, in words for its page. How it goes from there its state says.
async function service_act(name, action)
{
    try {
        await control_call(`/api/v1/services/${encodeURIComponent(name)}/${action}`, 'POST');
        return '';
    }
    catch (error) {
        return `${LABELS[action]}: ${error.message}`;
    }
}

export default service_act;
