import time_said from './time_said.js';

// What is wrong with a machine, in a line under its name, '' when nothing is: since when it is
// offline, or the first of its own checks that Health calls bad. A service that failed on it is
// said of the service, not of the machine.
//
//     health    the status's health; null or undefined from a serviceman that keeps none
//     now       the time now, in ms: another day's is said with its day
function remote_trouble_said(remote, health, now)
{
    if (remote.phase !== 'online') {
        return ((remote.left_at === null) || (remote.left_at === undefined)) ? 'offline' : `offline since ${time_said(remote.left_at, now)}`;
    }
    const areas = ((health === null) || (health === undefined)) ? [] : health.areas;
    const rows = areas.filter(v => v.key === 'machines').flatMap(v => v.rows);
    const row = rows.find(v => v.remote === remote.name);
    const bad = (row === undefined) ? undefined : row.checks.find(v => v.state === 'bad');
    return (bad === undefined) ? '' : `${bad.label}: ${bad.text}`;
}

export default remote_trouble_said;
