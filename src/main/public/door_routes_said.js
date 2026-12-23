// How a machine's door routes: by a table of its own or through serviceman, and whether it holds
// the latest one; tone is '', muted or bad
function door_routes_said(remote)
{
    const doors = (remote.doors === undefined) ? null : remote.doors;
    if (doors === null) {
        return {text: 'through serviceman', tone: 'muted', hint: 'An agent from before doors routed by themselves: every request goes through serviceman, and stops when it does'};
    }
    if (doors.error !== null) {
        return {text: 'its table could not be sent', tone: 'bad', hint: doors.error};
    }
    if ((doors.wanted !== null) && (doors.told === doors.wanted)) {
        const peer = (doors.peer === null) ? 'no peer port' : `peers reach it at ${doors.peer.addresses.join(', ')}:${doors.peer.port}`;
        return {text: 'by itself · latest table', tone: '', hint: `table ${doors.told} · ${peer}`};
    }
    if (remote.phase !== 'online') {
        return {text: `by itself · ${(doors.told === null) ? 'no table yet' : 'last table it had'}`, tone: 'muted', hint: 'Not connected: it goes on routing by the table it holds, and is sent the latest when it dials in'};
    }
    return {text: 'by itself · waiting for its table', tone: 'muted', hint: 'The latest table is on its way'};
}

export default door_routes_said;
