const tailnet_name_read = require('./tailnet_name_read');

// An app's own link on the tailnet, serviceman's name there and the app's port, which opens it on
// every device with nothing to set up: http://serviceman.tail1234.ts.net:3402/, https once
// tailscale gave the certificate. null off the tailnet, and while its port does not listen
// (app_ports_here)
function app_tailnet_of(app, service)
{
    const name = tailnet_name_read.known();
    const found = app.app_ports_here[service.name];
    if ((name === null) || (found === undefined) || (found.error !== null)) {
        return null;
    }
    const scheme = (app.tailnet_cert.context === null) ? 'http' : 'https';
    return `${scheme}://${name}:${found.port}/`;
}

module.exports = app_tailnet_of;
