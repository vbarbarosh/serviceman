// A machine's door as its agent says it, {mode, path}; null for one that has none, or away
function door_of(remote)
{
    return ((remote.machine === null) || (remote.machine === undefined) || (remote.machine.door === undefined)) ? null : remote.machine.door;
}

export default door_of;
