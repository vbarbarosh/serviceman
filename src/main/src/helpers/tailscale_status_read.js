const tailscale_run = require('./tailscale_run');

const TIMEOUT_MS = 5000;

// tailscale's word on this machine now, `tailscale status --json`: {here, error, json}. here
// false where there is no tailscale; error why it said nothing, null when it did; json {} when
// it gave none. What it printed is read even when it exited with an error.
function tailscale_status_read()
{
    return new Promise(function (resolve) {
        tailscale_run(['status', '--json'], {timeout: TIMEOUT_MS, maxBuffer: 8*1024*1024}, function (error, stdout, stderr) {
            if ((error !== null) && (error.code === 'ENOENT')) {
                resolve({here: false, error: tailscale_run.reason_of(error, stderr), json: {}});
                return;
            }
            try {
                resolve({here: true, error: null, json: JSON.parse(String(stdout))});
            }
            catch {
                resolve({here: true, error: (error === null) ? 'tailscale status said no JSON' : tailscale_run.reason_of(error, stderr), json: {}});
            }
        });
    });
}

module.exports = tailscale_status_read;
