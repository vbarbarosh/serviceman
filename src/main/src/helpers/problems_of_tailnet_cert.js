// What tailscale says when it is asked all the same while HTTPS is off for the tailnet, the one
// reason the tailnet's owner mends in Tailscale's admin rather than here
const RE_HTTPS_OFF = /does not support getting TLS certs/;
// Where HTTPS is turned on for a tailnet: the DNS page of Tailscale's admin, HTTPS Certificates
const TAILSCALE_DNS_URL = 'https://login.tailscale.com/admin/dns';

// The apps' own ports answering http alone, because tailscale gives no certificate for
// serviceman's tailnet name (tailnet_cert_read): said with the reason, what mends it, and the
// page that mends it where there is one. HTTPS off for the tailnet is told by tailscale before
// any ask (off), or by its refusal. A certificate held whose renewal fails is no problem yet: it
// is used until it ends. It is found and logged however "apps": {"http_said"} is set; that
// decides only where it is said (the page's state, the page of apps).
function problems_of_tailnet_cert(app)
{
    const cert = app.tailnet_cert;
    // With the apps off the tailnet there is no port to answer https on, and nothing missing
    if ((app.config.apps.ports === null) || (cert.context !== null) || ((cert.off !== true) && (cert.error === null))) {
        return [];
    }
    const off = (cert.off === true) || RE_HTTPS_OFF.test(cert.error);
    // In a few words, for the note beside each app's tailnet link
    const why = off ? 'HTTPS disabled for the tailnet' : 'No certificate from tailscale';
    return [{
        key: 'tailnet_cert',
        kind: 'tailnet',
        remote: null,
        subject: 'Apps: no HTTPS',
        why,
        cause: (cert.off === true) ? why : `tailscale: ${cert.error}`,
        fix: off ? 'Tailscale admin: DNS, HTTPS Certificates' : 'Retried every 10 min',
        link: off ? {text: 'Enable HTTPS', href: TAILSCALE_DNS_URL} : null,
        since: null,
    }];
}

module.exports = problems_of_tailnet_cert;
