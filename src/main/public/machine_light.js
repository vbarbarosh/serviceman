import remote_trouble_said from './remote_trouble_said.js';
import remote_unanswered_said from './remote_unanswered_said.js';

// The light of a machine as it is drawn (machine_drawing), on Home and in the head of its page: dark
// while it is away, red for what is wrong with it, amber while it does not answer, green
//
//     health    the status's health; null or undefined from a serviceman that keeps none
//     now       the time now, in ms
function machine_light(remote, health, now)
{
    if (remote.phase !== 'online') {
        return 'dark';
    }
    if (remote_trouble_said(remote, health, now) !== '') {
        return 'red';
    }
    return (remote_unanswered_said(remote) === '') ? 'green' : 'amber';
}

export default machine_light;
