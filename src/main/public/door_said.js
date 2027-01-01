import door_of from './door_of.js';

// A machine's door in a few words: none, its own user's alone, or open to its web server
function door_said(remote)
{
    const door = door_of(remote);
    if (remote.phase !== 'online') {
        return 'offline';
    }
    if (door === null) {
        return 'none';
    }
    return (door.mode === '0600') ? `${door.mode}, agent only` : `${door.mode}, open`;
}

export default door_said;
