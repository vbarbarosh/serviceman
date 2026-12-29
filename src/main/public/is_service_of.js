import service_machine_of from './service_machine_of.js';

// Whether a service is among those of a machine: one it may run on, by its name or by a #tag it
// has, and for what serviceman keeps itself the one serviceman runs on (service_machine_of)
//
//     remote   the machine's view, as the status has it
function is_service_of(service, remote)
{
    if (service.remotes.length === 0) {
        return service_machine_of(service, [remote]) === remote.name;
    }
    return service.remotes.some(v => (v.startsWith('#') ? remote.tags.includes(v.slice(1)) : (v === remote.name)));
}

export default is_service_of;
