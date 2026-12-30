// Why a service has no other machine to move to, in words, or '' for one that has: one serviceman
// starts, on one machine it names. One of a list or of a #tag keeps nothing, and its list is a
// setting; an app that already runs is somebody else's; a folder of files is on no machine.
function service_move_can(service)
{
    if (service.type === 'files') {
        return `${service.name} is a folder of files serviceman serves itself: it is on no machine`;
    }
    if (service.type === 'external') {
        return `${service.name} runs by itself where it is, and serviceman only gives it an address`;
    }
    if ((service.remotes.length !== 1) || service.remotes[0].startsWith('#')) {
        return `${service.name} runs on whichever of ${service.remotes.join(', ')} is there: change that list on its page, at Machine`;
    }
    return '';
}

module.exports = service_move_can;
