// The machine a service is on, by its name: the one a copy of it runs on; while none does, the one
// a start would take, the first it may run on that is online. What serviceman keeps itself, a folder
// of files or a socket of its own, is on the machine serviceman runs on. '' when nothing says: an
// address, a #tag before a start picks a machine by it, and serviceman on none of the machines.
//
//     remotes   the machines' views, as the status has them
function service_machine_of(service, remotes)
{
    const running = service.instances.find(v => (v.remote !== null));
    if (running !== undefined) {
        return running.remote;
    }
    const named = service.remotes.filter(v => (v.startsWith('#') === false));
    if (named.length > 0) {
        return named.find(v => remotes.some(vv => ((vv.name === v) && (vv.phase === 'online')))) || named[0];
    }
    const here = service_kept(service) ? remotes.find(v => (v.serviceman_here === true)) : undefined;
    return (here === undefined) ? '' : here.name;
}

function service_kept(service)
{
    return (service.type === 'files') || ((service.socket !== null) && (service.remotes.length === 0));
}

export default service_machine_of;
