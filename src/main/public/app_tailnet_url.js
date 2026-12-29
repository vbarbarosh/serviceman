// An app's own port on serviceman's tailnet name: every device of the tailnet opens it there, with no
// name or DNS set up, over https once the port answers it on the tailnet's certificate; '' while it
// does not listen or the name is not known.
//
//     state   the status, with app_ports, {<name>: {port, error}}, and tailnet
function app_tailnet_url(state, name)
{
    const ports = state.app_ports;
    const found = ((ports === undefined) || (ports === null) || (ports[name] === undefined)) ? null : ports[name];
    const tailnet = ((state.tailnet === undefined) || (state.tailnet === null)) ? null : state.tailnet.name;
    if ((found === null) || (found.error !== null) || (tailnet === null)) {
        return '';
    }
    return `${(state.tailnet.https === true) ? 'https' : 'http'}://${tailnet}:${found.port}/`;
}

export default app_tailnet_url;
