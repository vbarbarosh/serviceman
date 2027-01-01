// How a machine's door routes: by a table of its own or through serviceman, and whether it holds
// the latest one; tone is '', muted or bad
function door_routes_said(remote)
{
    const doors = (remote.doors === undefined) ? null : remote.doors;
    if (doors === null) {
        return {text: 'via serviceman', tone: 'muted', hint: 'Old agent: requests fail while serviceman is down'};
    }
    if (doors.error !== null) {
        return {text: 'update failed', tone: 'bad', hint: doors.error};
    }
    if ((doors.wanted !== null) && (doors.told === doors.wanted)) {
        const peers = (doors.peer === null) ? ['No peer port'] : doors.peer.addresses.map(v => `Peer ${v.includes(':') ? `[${v}]` : v}:${doors.peer.port}`);
        return {text: 'up to date', tone: '', hint: [`Table ${doors.told}`].concat(peers).join('\n')};
    }
    if (remote.phase !== 'online') {
        return {text: (doors.told === null) ? 'no routes' : 'last known routes', tone: 'muted', hint: 'Offline'};
    }
    return {text: 'updating…', tone: 'muted', hint: ''};
}

export default door_routes_said;
