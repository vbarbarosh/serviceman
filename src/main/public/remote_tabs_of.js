import machine_is_new from './machine_is_new.js';

// The tabs a machine's page has, of all there are: those its agent must answer only while it is
// linked, Install only while it is not. One only named so far has Install first, in the place of
// its Overview: nothing is known of it yet.
//
//     tabs   [{key, label, main, online}, …], online true for those its agent must answer, false
//            for Install, left out for the rest
function remote_tabs_of(remote, tabs)
{
    const online = (remote.phase === 'online');
    const had = tabs.filter(v => (v.online === undefined) || (v.online === online));
    if (machine_is_new(remote) === false) {
        return had;
    }
    const install = had.filter(v => v.key === 'install').map(v => Object.assign({}, v, {main: true}));
    return install.concat(had.filter(v => (v.key !== 'install') && (v.key !== 'overview')));
}

export default remote_tabs_of;
