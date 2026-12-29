import apps_names_on from './apps_names_on.js';
import apps_suffix from './apps_suffix.js';

// The page of every app, at each name a browser reaches it by (apps_page_of on the server):
// apps.localhost on this computer, serviceman's own tailnet name on every device of the tailnet, the
// apps domain where the tailnet answers its names. A name a service has is that service's, and gives
// no link here.
//
//     state   the status
//     ->      [{href, text, where}]
function apps_page_links(state)
{
    const {port} = state.listen;
    const at = (port === 80) ? '' : `:${port}`;
    const taken = new Set(state.services.flatMap(v => v.publish.hosts.map(vv => vv.split('/')[0].toLowerCase())));

    // Off the tailnet, the apps have no page there either
    const is_on_tailnet = (state.apps.ports !== null) && (state.tailnet !== undefined) && (state.tailnet !== null);
    const out = [];
    const names = [[`apps.${apps_suffix(state)}`, 'on this computer'], [is_on_tailnet ? state.tailnet.name : null, 'on every device of your tailnet']];
    if (apps_names_on(state)) {
        names.push([state.apps.domain, 'on your tailnet, by its name']);
    }
    for (const [name, where] of names) {
        if ((name !== null) && (taken.has(name.toLowerCase()) === false)) {
            out.push({href: `http://${name}${at}/`, text: `${name}${at}`, where});
        }
    }
    return out;
}

export default apps_page_links;
