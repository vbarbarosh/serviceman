const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tailscale_run = require('../src/main/src/helpers/tailscale_run');
const tailscale_view = require('../src/main/src/helpers/tailscale_view');
const test = require('node:test');

// tailscale as the image has it, told by a file what to answer: its status, or that it is not
// there at all
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-tailscale-view-'));
const status_file = path.join(fake, 'status.json');
fs.writeFileSync(path.join(fake, 'tailscale'), `#!/bin/sh
case "$1" in
    status) cat "${status_file}" ;;
    cert) echo "-----BEGIN PRIVATE KEY-----"; echo secret; echo "-----END PRIVATE KEY-----" ;;
esac
`, {mode: 0o755});

// The Tailscale page's word on this machine: on the tailnet, waiting for a sign-in, or with no
// tailscale at all; and every call kept, what it printed never
test('the Tailscale page says what tailscale says, and keeps each call but not its output', async function (t) {
    const path_before = process.env.PATH;
    const state = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-tailscale-view-state-'));
    t.after(function () {
        process.env.PATH = path_before;
        fs.rmSync(fake, {recursive: true, force: true});
        fs.rmSync(state, {recursive: true, force: true});
    });
    const app = app_from_config(config_from_json({services: []}, state));

    process.env.PATH = `${fake}${path.delimiter}${path_before}`;
    fs.writeFileSync(status_file, JSON.stringify({Version: '1.90.6', BackendState: 'Running', Self: {DNSName: 'serviceman.tail1234.ts.net.', TailscaleIPs: ['100.64.0.20']}, CurrentTailnet: {Name: 'tail1234', MagicDNSEnabled: true}, CertDomains: ['serviceman.tail1234.ts.net']}));
    const running = await tailscale_view(app);
    assert.deepStrictEqual([running.here, running.state, running.name, running.addresses, running.magic_dns, running.cert_domains, running.login_link], [true, 'Running', 'serviceman.tail1234.ts.net', ['100.64.0.20'], true, ['serviceman.tail1234.ts.net'], null]);
    assert.strictEqual(running.certificate.held, false, 'none held before it is asked');
    assert.strictEqual(running.certificate.wanted, true);
    assert.strictEqual(running.certificate.https_off, null, 'nothing missing before it is asked');
    // The apps off the tailnet: the page says none is wanted, rather than what is missing
    app.config.apps.ports = null;
    assert.strictEqual((await tailscale_view(app)).certificate.wanted, false);
    app.config.apps.ports = 3400;
    // Refused: why, what mends it and where, said here even while every other page keeps it
    // unsaid ("apps": {"http_said": false}), beside the switch that brings it back
    app.tailnet_cert.error = '500 Internal Server Error: your Tailscale account does not support getting TLS certs';
    for (const said of [true, false]) {
        app.config.apps.http_said = said;
        const refused = (await tailscale_view(app)).certificate.https_off;
        assert.strictEqual(refused.why, 'HTTPS disabled for the tailnet', `http_said ${said}`);
        assert.deepStrictEqual([refused.fix, refused.link.text], ['Tailscale admin: DNS, HTTPS Certificates', 'Enable HTTPS']);
        assert.deepStrictEqual(refused.link, {text: 'Enable HTTPS', href: 'https://login.tailscale.com/admin/dns'});
    }
    app.config.apps.http_said = true;
    app.tailnet_cert.error = null;

    fs.writeFileSync(status_file, JSON.stringify({BackendState: 'NeedsLogin', AuthURL: 'https://login.tailscale.com/a/1a2b3c', Self: {DNSName: ''}, CertDomains: null}));
    const login = await tailscale_view(app);
    assert.deepStrictEqual([login.state, login.login_link, login.name, login.cert_domains], ['NeedsLogin', 'https://login.tailscale.com/a/1a2b3c', null, []]);

    await new Promise(v => tailscale_run(['cert', '--cert-file', '-', '--key-file', '-', 'serviceman.tail1234.ts.net'], {}, v));
    const calls = tailscale_run.calls();
    assert.strictEqual(calls[0].command, 'tailscale cert --cert-file - --key-file - serviceman.tail1234.ts.net', 'the newest first');
    assert.strictEqual(calls[0].error, null);
    assert.strictEqual(JSON.stringify(calls).includes('secret'), false, 'what a call printed, a key above all, is never kept');
    // The same call with the same answer again, as every 10 minutes: counted on its row
    await new Promise(v => tailscale_run(['cert', '--cert-file', '-', '--key-file', '-', 'serviceman.tail1234.ts.net'], {}, v));
    const again = tailscale_run.calls();
    assert.strictEqual(again.length, calls.length, 'no new row');
    assert.deepStrictEqual([again[0].times, again[0].first_at], [2, calls[0].at]);
    assert.ok(again[0].at >= calls[0].at, 'when the last of its times was made');
    assert.strictEqual(again[1].command, calls[1].command, 'the calls before it as they were');

    process.env.PATH = path.join(fake, 'none');
    const none = await tailscale_view(app);
    assert.deepStrictEqual([none.here, none.error, none.state], [false, 'no tailscale here', null]);
    assert.strictEqual(tailscale_run.calls()[0].error, 'no tailscale here');
});
