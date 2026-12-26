import clock_of from './clock_of.js';
import service_state_word from './service_state_word.js';

// What is wrong with a service, in a line under its name, '' when nothing is: it broke, it lost
// its machine or its machine is offline, or it gave up restarting. Of one whose machine is
// offline, what it says of itself is old, so the machine's absence is said instead.
//
//     remotes   the machines' views, as the status has them
//     now       the time now, in ms: another day's is said with its day
function service_trouble_said(service, remotes, now)
{
    const away = machine_away_of(service, remotes);
    if (away !== null) {
        return ((away.left_at === null) || (away.left_at === undefined)) ? 'machine offline' : `machine offline since ${clock_of(away.left_at, now)}`;
    }
    if ((service.phase === 'failed') || (service.phase === 'lost') || (service.gave_up === true) || ((service.error !== null) && (service.phase !== 'running'))) {
        // Its reason opens with its name, for the log: here it stands right under that name
        return (service.error || '').replace(`${service.name}: `, '') || service_state_word(service);
    }
    return '';
}

// The one machine a service runs on, when it is not linked now; null while it is, for a service
// with a choice of machines, and for one that runs on none
function machine_away_of(service, remotes)
{
    if (((service.type !== 'docker') && (service.type !== 'shell')) || (service.remotes.length !== 1)) {
        return null;
    }
    const found = remotes.find(v => v.name === service.remotes[0]);
    return ((found !== undefined) && (found.phase !== 'online')) ? found : null;
}

export {machine_away_of};
export default service_trouble_said;
