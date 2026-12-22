// What each state of a mount is called, and its pill's tone
const STATES = {
    mounted: {label: 'mounted', tone: 'run'},
    telling: {label: 'on its way', tone: 'busy'},
    waiting: {label: 'waiting', tone: 'idle'},
    busy: {label: 'in use', tone: 'busy'},
    unmounted: {label: 'not mounted', tone: 'idle'},
    not_empty: {label: 'not empty', tone: 'bad'},
    taken: {label: 'path taken', tone: 'bad'},
    cannot: {label: 'cannot mount', tone: 'bad'},
    gone: {label: 'no such machine', tone: 'bad'},
    error: {label: 'failed', tone: 'bad'},
};

// How a shared folder stands on one machine: {label, tone, why}. why is what a state that is not
// plain mounted has to say, what holds it or why it was refused, as the machine said it; ''
// when there is nothing to add
function shared_mount_said(mount)
{
    return Object.assign({why: why_of(mount)}, (STATES[mount.state] === undefined) ? STATES.error : STATES[mount.state]);
}

function why_of(mount)
{
    if ((mount.state === 'mounted') || (mount.state === 'telling')) {
        return '';
    }
    if ((mount.state === 'busy') && Array.isArray(mount.users) && (mount.users.length > 0)) {
        const names = Array.from(new Set(mount.users.map(v => v.command))).slice(0, 3).join(', ');
        const now = (mount.now === 'ro') ? 'read-only' : 'read-write';
        return ((mount.now === undefined) || (mount.now === null)) ? `In use by ${names}: it changes once they let go.` : `In use by ${names}: still ${now}, and changed once they let go.`;
    }
    return ((mount.error === undefined) || (mount.error === null)) ? '' : mount.error;
}

export default shared_mount_said;
