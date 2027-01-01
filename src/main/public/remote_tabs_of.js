import machine_is_new from './machine_is_new.js';

// The tabs a remote's page has, each in one place whatever state the remote is in: those its agent
// must answer are disabled while it is away. Install is there only then, after the rest; one only
// named so far has it first, in the place of its Overview: nothing is known of it yet.
//
//     tabs   [{key, label, main, online}, …], online true for those its agent must answer, false
//            for Install, left out for the rest
//     ->     [{key, label, main, online, disabled}, …]
function remote_tabs_of(remote, tabs)
{
    const online = (remote.phase === 'online');
    const had = tabs.filter(v => (v.online !== false) || (online === false)).map(v => Object.assign({}, v, {disabled: ((v.online === true) && (online === false))}));
    if (machine_is_new(remote) === false) {
        return had;
    }
    const install = had.filter(v => v.key === 'install').map(v => Object.assign({}, v, {main: true}));
    return install.concat(had.filter(v => (v.key !== 'install') && (v.key !== 'overview')));
}

export default remote_tabs_of;
