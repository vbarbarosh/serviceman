const child_process = require('child_process');

// How many of the last calls are kept for the Tailscale page, a call repeated with the same
// answer counting once
const CALLS_KEPT = 50;

const calls = [];

// tailscale run as child_process.execFile runs it, `tailscale <args>`, and each call kept for the
// Tailscale page: when, what was asked, how long it took, and why it failed. What it printed is
// never kept: `tailscale cert` prints the certificate's key. A call that asks and gets the same
// as the one before it, every 10 minutes, is kept as that one again, counted, so the calls kept
// go back days rather than hours.
//
//     calls()   [{at, first_at, times, command, ms, error}], the newest first: at and ms of the
//               last of its times, first_at of the first; error null for a call that went
function tailscale_run(args, options, done)
{
    const at = Date.now();
    child_process.execFile('tailscale', args, options, function (error, stdout, stderr) {
        call_keep({at, command: `tailscale ${args.join(' ')}`, ms: Date.now() - at, error: (error === null) ? null : reason_of(error, stderr)});
        done(error, stdout, stderr);
    });
}

// A call kept, or counted on the one before it when it is that one again
function call_keep(call)
{
    const last = calls[0];
    if ((last !== undefined) && (last.command === call.command) && (last.error === call.error)) {
        Object.assign(last, {at: call.at, ms: call.ms, times: last.times + 1});
        return;
    }
    calls.unshift({...call, first_at: call.at, times: 1});
    calls.splice(CALLS_KEPT);
}

// Why a call failed in tailscale's own words, its last line, or the error itself: not there,
// timed out
function reason_of(error, stderr)
{
    if (error.code === 'ENOENT') {
        return 'no tailscale here';
    }
    const said = String(stderr || '').trim().split('\n').pop();
    return (said === '') ? error.message : said;
}

tailscale_run.calls = function () {
    return calls.map(v => ({...v}));
};

tailscale_run.reason_of = reason_of;

module.exports = tailscale_run;
