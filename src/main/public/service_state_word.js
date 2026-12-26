import machine_away_of from './machine_away_of.js';
import machine_is_new from './machine_is_new.js';
import service_silent from './service_silent.js';

// How a service stands, in the word its kind says it with: its machine is offline, or was only
// named so far; what it is doing now; a folder of files is served, an address already running answers, one that sleeps
// until visited is asleep; one that runs and does not answer says that, or how many of its copies
// do.
//
//     remotes   the machines' views, as the status has them; left out, nothing is said of a
//               machine
function service_state_word(service, remotes = [])
{
    const away = machine_away_of(service, remotes);
    if (away !== null) {
        return machine_is_new(away) ? 'machine not connected yet' : 'machine offline';
    }
    if (service.doing !== null) {
        return service.doing;
    }
    const silent = service_silent(service).length;
    if (silent > 0) {
        const well = service.instances.filter(v => v.phase === 'running').length - silent;
        return (well === 0) ? 'no answer' : `${well} of ${well + silent} ${(well === 1) ? 'answers' : 'answer'}`;
    }
    if (service.phase === 'running') {
        return {files: 'served', external: 'answers'}[service.type] || 'running';
    }
    if ((service.phase === 'stopped') && (service.policy.start === 'on_demand')) {
        return 'asleep';
    }
    return service.phase;
}

export default service_state_word;
