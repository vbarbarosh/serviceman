// Where a service opens, {host, url}, both '' for one with no address: its name under the apps'
// domain where the tailnet answers those names (apps.dns), so the link opens on every device
// there, and otherwise the one on serviceman's own door here. A name with a path keeps it.
//
//     state    the page's state: its listen port and its apps
function service_address(service, state)
{
    const hosts = service.publish.hosts;
    if (hosts.length === 0) {
        return {host: '', url: ''};
    }
    const apps = (state.apps === undefined) ? null : state.apps;
    const domain = ((apps === null) || (apps.domain === undefined)) ? null : apps.domain;
    const names_on = (domain !== null) && (apps.dns !== null) && (apps.dns !== undefined);
    const host = hosts.find(v => (((domain !== null) && v.split('/')[0].endsWith(`.${domain}`)) === names_on)) || hosts[0];
    const at = host.indexOf('/');
    const name = (at === -1) ? host : host.slice(0, at);
    const path = (at === -1) ? '/' : host.slice(at);
    return {host, url: `http://${name}${(state.listen.port === 80) ? '' : `:${state.listen.port}`}${path}`};
}

export default service_address;
