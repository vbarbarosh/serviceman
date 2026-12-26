import clock_of from './clock_of.js';
import machine_away_of from './machine_away_of.js';
import machine_is_new from './machine_is_new.js';
import service_silent from './service_silent.js';
import service_state_word from './service_state_word.js';

// What is wrong with a service, in a line under its name, '' when nothing is: it broke, it lost
// its machine or its machine is offline, it gave up restarting, or it runs and does not answer.
// Of one whose machine is offline, what it says of itself is old, so the machine's absence is
// said instead; one that waits for a machine only named so far has nothing wrong with it.
//
//     remotes   the machines' views, as the status has them
//     now       the time now, in ms: another day's is said with its day
function service_trouble_said(service, remotes, now)
{
    return down_said(service, remotes, now) || silence_said(service);
}

function down_said(service, remotes, now)
{
    const away = machine_away_of(service, remotes);
    if ((away !== null) && machine_is_new(away)) {
        return '';
    }
    if (away !== null) {
        return ((away.left_at === null) || (away.left_at === undefined)) ? 'machine offline' : `machine offline since ${clock_of(away.left_at, now)}`;
    }
    if ((service.phase === 'failed') || (service.phase === 'lost') || (service.gave_up === true) || ((service.error !== null) && (service.phase !== 'running'))) {
        // Its reason opens with its name, for the log: here it stands right under that name
        return (service.error || '').replace(`${service.name}: `, '') || service_state_word(service);
    }
    return '';
}

// What the last look heard: which machine gave no answer, or how many copies of several
function silence_said(service)
{
    const silent = service_silent(service);
    if (silent.length === 0) {
        return '';
    }
    const running = service.instances.filter(v => v.phase === 'running').length;
    if (running > 1) {
        return `${silent.length} of ${running} copies ${(silent.length === 1) ? 'does' : 'do'} not answer`;
    }
    return (silent[0].remote === null) ? 'does not answer' : `does not answer on ${silent[0].remote}`;
}

export default service_trouble_said;
