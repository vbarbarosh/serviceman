const crypto = require('crypto');
const log_event = require('./log_event');
const tailnet_name_read = require('./tailnet_name_read');
const tailscale_run = require('./tailscale_run');
const tailscale_status_read = require('./tailscale_status_read');
const tls = require('tls');

// The first one takes a while: tailscale asks Let's Encrypt for it and waits for its DNS
const TIMEOUT_MS = 180000;
// tailscale renews the one it holds well before it ends and gives that one until then: asked
// once a day, the one in use is never the old one for long
const RENEW_MS = 86400000;
// One that tailscale could not give, or that the tailnet gives none of, is looked for again
// after this long
const RETRY_MS = 600000;

const RE_PEM = /-----BEGIN ([A-Z ]+)-----[\s\S]+?-----END \1-----/g;

// The tailnet's certificate for serviceman's own tailnet name (serviceman.tail1234.ts.net), as
// tailscale in its image gives it, for each app's own port to answer https with
// (app_ports_here). It is kept in memory alone; tailscale keeps its own copy. With no
// tailscale, off the tailnet, or on a tailnet that gives no certificates there is none: the
// ports answer http as before, and the log says why, once per reason.
//
// A tailnet with HTTPS off in its DNS settings gives none, and tailscale says so before it is
// asked: serviceman's name is not among the names it lists (`CertDomains` in `tailscale status
// --json`). Then nothing is asked, since tailscale would only refuse it; it is looked at again
// every 10 minutes, so HTTPS turned on takes effect with no restart.
//
// Called at the start and on the minute; it asks only when one is due, one ask at a time.
// app.tailnet_cert holds {domain, context, until, at, off, error, busy}: context null while
// there is none; off true while the tailnet gives none.
async function tailnet_cert_read(app)
{
    const held = app.tailnet_cert;
    // The apps off the tailnet ("apps": {"ports": null}): no port answers https, so none is asked
    // for, and serviceman's name goes into no public log of certificates
    if (app.config.apps.ports === null) {
        return;
    }
    const wait = (held.context === null) ? RETRY_MS : RENEW_MS;
    if (held.busy || ((held.at !== 0) && (Date.now() - held.at < wait))) {
        return;
    }
    held.busy = true;
    try {
        // Not on the tailnet yet: asked again on the next minute
        const domain = await tailnet_name_read();
        if (domain === null) {
            return;
        }
        held.at = Date.now();
        if (await cert_given(domain) === false) {
            const then = (held.context === null) ? 'not asked: the apps\' ports answer http; looked at again in 10 minutes' : `not asked: the one held is used until ${held.until}; looked at again tomorrow`;
            if (held.off === false) {
                log_event(app, 'tailnet_cert_error', {domain, reason: 'HTTPS is off for the tailnet: it gives no certificates', then});
            }
            Object.assign(held, {off: true, error: null});
            return;
        }
        held.off = false;
        try {
            const pair = pair_of(await cert_ask(domain));
            const until = new Date(new crypto.X509Certificate(pair.cert).validTo).toISOString();
            const context = tls.createSecureContext(pair);
            if ((held.domain !== domain) || (held.until !== until)) {
                log_event(app, 'tailnet_cert', {domain, until});
            }
            Object.assign(held, {domain, context, until, error: null});
        }
        catch (error) {
            // One held is still good until it ends, and is kept
            const then = (held.context === null) ? 'the apps\' ports answer http; asked again in 10 minutes' : `the one held is used until ${held.until}; asked again tomorrow`;
            if (error.message !== held.error) {
                log_event(app, 'tailnet_cert_error', {domain, reason: error.message, then});
            }
            held.error = error.message;
        }
    }
    finally {
        held.busy = false;
    }
}

// Whether the tailnet gives a certificate for this name, as tailscale lists the names it gives
// one for: true or false, or null when tailscale said nothing to tell by, and then it is asked
// as before and says itself why there is none
async function cert_given(domain)
{
    const status = await tailscale_status_read();
    if (status.error !== null) {
        return null;
    }
    const listed = status.json.CertDomains;
    return Array.isArray(listed) && listed.includes(domain);
}

// What `tailscale cert` prints with both its files on stdout: the certificate, then the key
function cert_ask(domain)
{
    return new Promise(function (resolve, reject) {
        tailscale_run(['cert', '--cert-file', '-', '--key-file', '-', domain], {timeout: TIMEOUT_MS, maxBuffer: 1024*1024}, function (error, stdout, stderr) {
            if (error !== null) {
                // tailscale's own last line says why: a tailnet with HTTPS off, a name it does not have
                reject(new Error(tailscale_run.reason_of(error, stderr)));
                return;
            }
            resolve(String(stdout));
        });
    });
}

// The certificate with its chain, and the key: {cert, key}
function pair_of(text)
{
    const blocks = text.match(RE_PEM) || [];
    const cert = blocks.filter(v => v.startsWith('-----BEGIN CERTIFICATE-----')).join('\n');
    const key = blocks.find(v => /^-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(v));
    if ((cert === '') || (key === undefined)) {
        throw new Error('tailscale cert printed no certificate and key');
    }
    return {cert, key};
}

tailnet_cert_read.pair_of = pair_of;

module.exports = tailnet_cert_read;
