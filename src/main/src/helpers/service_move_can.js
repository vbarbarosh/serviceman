// Why a service has no other remote to move to, in words, or '' for one that has: one serviceman
// starts, on one remote it names. One of a list or of a #tag keeps nothing, and its list is a
// setting; an app that already runs is somebody else's; a folder of files is on no remote.
function service_move_can(service)
{
    if (service.type === 'files') {
        return 'Static files: not on a remote';
    }
    if (service.type === 'external') {
        return 'External: not run by serviceman';
    }
    if ((service.remotes.length !== 1) || service.remotes[0].startsWith('#')) {
        return `Runs on several remotes: ${service.remotes.join(', ')}`;
    }
    return '';
}

module.exports = service_move_can;
