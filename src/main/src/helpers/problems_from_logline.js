// A machine's lines on their way to Logline, and what keeps them from it: Logline refusing
// them, nothing sent for a while though lines wait, lines Logline will never take put aside on
// the machine, or the store on the machine near its cap, past which collecting stops and what
// Docker drops in the meantime is lost.
//
//     status   remote.state.stats.logline, as the agent says it (agent_logline.status)
const SILENT_MS = 10*60*1000;
const NEAR_CAP = 0.8;
// The 4xx answers an agent waits through, as its logline_ship has them, besides the token's
// 401 and 403: any other 4xx is Logline saying it will never take the lines as they are
const WAITED = ['404', '408', '425', '429'];

function problems_from_logline(remote, status, now)
{
    const out = [];
    if ((status === null) || (status === undefined) || (status.collecting !== true)) {
        return out;
    }
    const waiting = status.waiting;
    const oldest = ((waiting === undefined) || (waiting.oldest === null)) ? null : Date.parse(waiting.oldest);
    const since = Number.isFinite(oldest) ? oldest : null;
    const answer = status.last_answer;
    if ((answer !== null) && (answer !== undefined) && (answer !== 'ok')) {
        out.push({
            key: `logline_refused:${remote}`,
            kind: 'logline',
            remote,
            subject: `${remote}: logs refused`,
            cause: `Logline: ${answer}`,
            fix: fix_of(answer),
            since,
            tab: 'logs',
        });
    }
    else if ((waiting !== undefined) && (waiting.lines > 0) && (status.last_sent_at !== null) && (now - Date.parse(status.last_sent_at) >= SILENT_MS)) {
        out.push({
            key: `logline_silent:${remote}`,
            kind: 'logline',
            remote,
            subject: `${remote}: no logs sent`,
            cause: `${waiting.lines.toLocaleString('en-US')} ${(waiting.lines === 1) ? 'line' : 'lines'} waiting, last sent ${minutes(now - Date.parse(status.last_sent_at))} ago`,
            fix: '',
            since: Date.parse(status.last_sent_at),
            tab: 'logs',
        });
    }
    const aside = status.aside;
    if ((aside !== null) && (aside !== undefined) && (aside.files > 0)) {
        out.push(problem_of_aside(remote, aside, refusal(answer), since));
    }
    if ((waiting !== undefined) && Number.isFinite(status.cap_bytes) && (status.cap_bytes > 0) && (waiting.bytes >= status.cap_bytes*NEAR_CAP)) {
        const full = (waiting.bytes >= status.cap_bytes);
        out.push({
            key: `logline_full:${remote}`,
            kind: 'logline',
            remote,
            subject: full ? `${remote}: log collection stopped` : `${remote}: log queue almost full`,
            cause: `${mb(waiting.bytes)} of ${mb(status.cap_bytes)} waiting`,
            fix: full ? 'New lines may be lost' : 'Collection stops when full',
            since,
            tab: 'logs',
        });
    }
    return out;
}

// Lines put aside on the machine. They hold nothing back while refused/ has room, nor once it is
// full until Logline refuses one more line: only then does that line wait, with every line
// behind it, and the card turns from a warning to a failure that says since when. An agent from
// before the answer and the times leaves them out, and the card says what it can.
function problem_of_aside(remote, aside, refused, since)
{
    const held = aside.full && refused;
    const files = `${aside.files.toLocaleString('en-US')} ${(aside.files === 1) ? 'file' : 'files'}`;
    const answered = (typeof aside.answer === 'string') && (aside.answer !== '');
    const oldest = (typeof aside.oldest_at === 'string') ? Date.parse(aside.oldest_at) : NaN;
    const kept = `${files} in logline/spool/refused`;
    let subject = `${remote}: some logs refused`;
    let fix = 'Send by hand or delete';
    if (held) {
        subject = `${remote}: log sending blocked`;
        fix = 'Folder full: move or delete the files';
    }
    else if (aside.full) {
        subject = `${remote}: refused logs folder full`;
        fix = 'The next refused line blocks sending: move or delete the files';
    }
    return {
        key: `logline_aside:${remote}`,
        kind: 'logline',
        remote,
        level: held ? 'bad' : 'warn',
        subject,
        cause: answered ? `Logline: ${aside.answer}\n${kept}` : kept,
        fix,
        since: held ? since : (Number.isFinite(oldest) ? oldest : null),
        tab: 'logs',
    };
}

// Whether Logline's answer says it will never take the lines as they are: a 4xx the agent does
// not wait through, its token's 401 and 403 aside
function refusal(answer)
{
    return (typeof answer === 'string') && /^4\d\d\b/.test(answer) && (/^401|^403/.test(answer) === false) && (WAITED.includes(answer.slice(0, 3)) === false);
}

function fix_of(answer)
{
    if (/not from an address this token was issued for/.test(answer)) {
        return 'Restart Docker on the Logline machine';
    }
    if (/^401|^403/.test(answer)) {
        return 'New token required';
    }
    if (refusal(answer)) {
        return 'Refused lines kept in logline/spool/refused';
    }
    return 'Logline down or unreachable';
}

function minutes(ms)
{
    const m = Math.round(ms/60000);
    return (m < 120) ? `${m} min` : `${Math.round(m/60)} h`;
}

function mb(bytes)
{
    return `${Math.round(bytes/1024/1024).toLocaleString('en-US')} MB`;
}

module.exports = problems_from_logline;
