import service_machine_of from './service_machine_of.js';

// Why no new version of a service can be put in its place now, '' where it can: its folder is on a
// machine that is away. The files serviceman keeps itself wait for no machine.
//
//     service   as the status has it
//     remotes   the machines, as the status has them
function service_version_waits(service, remotes)
{
    if (service.type === 'files') {
        return '';
    }
    const name = service_machine_of(service, remotes);
    const machine = remotes.find(v => (v.name === name));
    return ((machine === undefined) || (machine.phase === 'online')) ? '' : `${name} is offline: a new version can come once it is back`;
}

export default service_version_waits;
