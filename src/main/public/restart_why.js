// Why a machine wants a restart, as the page that asks before one says it (restart_page): an
// update installed there does, by its agent's last word; null where none does
//
//     remote   a remote of the status, or undefined for one that is not in it
function restart_why(remote)
{
    if ((remote === undefined) || (remote.machine === undefined) || (remote.machine === null)) {
        return null;
    }
    const updates = remote.machine.updates;
    if ((updates === undefined) || (updates === null) || (updates.reboot !== true)) {
        return null;
    }
    return 'an installed update wants the machine restarted';
}

export default restart_why;
