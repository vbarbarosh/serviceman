// The one machine a service runs on or is reached through, when it is not linked now; null while
// it is, for a service with a choice of machines, and for one that has none
function machine_away_of(service, remotes)
{
    if ((service.type === 'files') || (service.remotes.length !== 1)) {
        return null;
    }
    const found = remotes.find(v => v.name === service.remotes[0]);
    return ((found !== undefined) && (found.phase !== 'online')) ? found : null;
}

export default machine_away_of;
