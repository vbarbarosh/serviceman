import clock_of from './clock_of.js';
import format_ms from './format_ms.js';
import machine_is_new from './machine_is_new.js';
import service_silent from './service_silent.js';
import service_trouble_said from './service_trouble_said.js';

// The lines of its own a note shows, the newest
const LINES_SHOWN = 3;

// What the note under a service's head says of how it stands, or null when the head says it
// all: on its way up, stopped by you, failed, stopping badly over and over, its machine away, or
// up with no answer.
// The note says why and what to do; Start and Stop stay in the head.
//
//     view      the service as the status has it
//     machine   the machine it runs on as the status has it ({name, phase, left_at,
//               linked_once}), or null
//     now       the time now, in ms
//     lines_below    true where its lines stand right under the note, on its Logs: they are not
//                    said twice, nor the way to them
//     fields_below   true where its fields do, on its Settings: a start with nothing more to say than
//                    the head has is left to the head, as its note would move them down and, a
//                    second later, back up from under the pointer
//
//     {tone: 'acc', icon: 'clock', title: 'Starting on vps1 · 12s so far',
//      text: 'It is up once it answers on port 8080.', lines: ['…'], progress: 0.4,
//      action: 'logs', ports: [8099]}
//
// ports, there while it starts and once it failed: those it listens on in the place of the one it
// was told; none when it listens there, or when nothing says.
//
// tone is acc, idle, bad or busy; icon clock, stop, bad, again or away; progress null when
// nothing says how far; action logs (All logs) or machine (See the machine)
function service_note_said(view, machine, now, {lines_below = false, fields_below = false} = {})
{
    // A program runs as one copy: the first says how it went
    const first = (view.instances.length === 0) ? null : view.instances[0];
    const lines = lines_below ? [] : view.said.slice(-LINES_SHOWN);
    const to_logs = lines_below ? '' : 'logs';
    if ((machine !== null) && machine_is_new(machine)) {
        const kept = (view.held === true) ? 'It stays stopped until you start it.' : 'serviceman takes it up there as soon as the machine dials in.';
        const then = (view.type === 'external') ? 'It answers once the machine is there.' : kept;
        return {tone: 'idle', icon: 'away', title: `${machine.name} is not connected yet`, text: `${then} The machine's page has the line to run there.`, lines: [], progress: null, action: 'machine'};
    }
    if ((machine !== null) && (machine.phase !== 'online')) {
        const since = ((machine.left_at === null) || (machine.left_at === undefined)) ? '' : ` since ${clock_of(machine.left_at, now)}`;
        const kept = (view.held === true) ? 'It stays stopped there until you start it.' : 'serviceman takes it up there as soon as the machine dials in again.';
        const then = (view.type === 'external') ? 'It answers again once the machine is back.' : kept;
        return {tone: 'busy', icon: 'away', title: `${machine.name} is offline${since}`, text: `${then} Nothing is lost: its settings wait here.`, lines: [], progress: null, action: 'machine'};
    }
    const silent = service_silent(view);
    if ((silent.length > 0) && (view.doing === null)) {
        const ours = (view.type !== 'external');
        const there = (silent[0].remote === null) ? 'there' : `on ${silent[0].remote}`;
        const mend = ours ? 'Restart it; its log says why it stopped answering.' : `serviceman does not start it: see that it runs ${there}.`;
        return {tone: 'bad', icon: 'bad', title: capital(service_trouble_said(view, [], now)), text: `${capital(silent[0].answer.detail)}. ${mend}`, lines: [], progress: null, action: ours ? 'logs' : ''};
    }
    if ((view.type === 'external') || (view.type === 'files')) {
        return null;
    }
    // Stopping badly over and over: waiting for its next try, or on its way up again after one
    const again = (first !== null) && (first.restarts > 1) && ((first.next_try_ms !== null) || (view.phase === 'starting'));
    if (again) {
        const next = (first.next_try_ms === null) ? 'it is starting again' : `the next try in ${format_ms(first.next_try_ms)}`;
        const how = (first.exit === null) ? 'it stopped' : `it ended with ${first.exit}`;
        const ran = (first.ran_ms === null) ? '' : ` after ${format_ms(first.ran_ms)}`;
        const since = ((first.restarts_since === null) || (first.restarts_since === undefined)) ? 'a while' : clock_of(first.restarts_since, now);

        // A program always brought back may have ended well, only too soon
        const badly = (first.exit === 'code 0') ? '' : ' badly';
        return {tone: 'busy', icon: 'again', title: `It stopped${badly} ${first.restarts} times since ${since}; ${next}`, text: `The last time ${how}${ran}. Stop ends it now.`, lines, progress: null, action: to_logs};
    }

    // On its way up or failed, and listening somewhere else than it was told to
    const listens = ((first === null) || (first.listens === undefined)) ? null : first.listens;
    const elsewhere = (listens === null) ? '' : ` ${capital(listens.text)}.`;
    const ports = (listens === null) ? [] : listens.ports;

    // A new version or an image on its way is said the same way, its copy shown in the note
    const has_copy = (view.copy !== null) && (view.copy !== undefined);
    if ((view.phase === 'starting') || (view.doing !== null) || has_copy) {
        const says_more = has_copy || (view.progress !== null) || (view.progress_text !== null) || (listens !== null);
        if (fields_below && (view.phase === 'starting') && (says_more === false)) {
            return null;
        }

        // On its way up, what it waits for is the text, not the title; other work is the title
        const doing = ((view.doing === null) || (view.phase === 'starting')) ? null : view.doing;

        // Work that names a place of its own takes no other: 'sending its new version to vps1'
        const where = ((machine === null) || / (from|to) /.test(doing || '')) ? '' : ` on ${machine.name}`;
        const word = (doing === null) ? (has_copy ? 'A new version on its way' : 'Starting') : capital(doing);
        const far = ((first === null) || (first.starting_ms === null)) ? '' : ` · ${format_ms(first.starting_ms)} so far`;
        const text = (view.progress_text !== null) ? view.progress_text : until_said(view);
        return {tone: 'acc', icon: 'clock', title: `${word}${where}${far}`, text: `${text}${elsewhere}`, lines, progress: view.progress, action: to_logs, ports};
    }
    if (view.phase === 'failed') {
        const how = ((first === null) || (first.exit === null)) ? 'It failed' : `It ended with ${first.exit}`;
        const ended = ((first === null) || (first.stopped_at === null) || (first.stopped_at === undefined)) ? view.stopped_at : first.stopped_at;
        const when = (ended === null) ? '' : ` at ${clock_of(ended, now)}`;
        const tries = (view.failures > 1) ? `, ${view.failures} starts in a row` : '';
        const gave_up = view.gave_up ? '; serviceman stopped trying' : '';
        const next = ((first !== null) && (first.next_try_ms !== null)) ? `; the next try in ${format_ms(first.next_try_ms)}` : '';

        // Its own lines say why best, under the title's word of how it ended. One that did not end, or
        // printed none, has serviceman's reason, its name taken off the front
        const reason = ((view.error === null) || (view.error === undefined)) ? '' : capital(view.error.replace(`${view.name}: `, '').replace(/ — serviceman stopped trying after .*$/, ''));
        const is_ended = (first !== null) && (first.exit !== null);
        const why = (is_ended || (reason === '')) ? 'Its last lines:' : `${reason.replace(/([^.?!])$/, '$1.')} Its last lines:`;
        const text = (lines.length > 0) ? why : reason;
        const answered = `Nothing answered on port ${view.publish.port}.${elsewhere}${(lines.length > 0) ? ' Its last lines:' : ''}`;
        return {tone: 'bad', icon: 'bad', title: `${how}${when}${tries}${gave_up}${next}`, text: (listens === null) ? text : answered, lines, progress: null, action: to_logs, ports};
    }
    if ((view.phase === 'stopped') && (view.held === true)) {
        const when = (view.stopped_at === null) ? '' : ` at ${clock_of(view.stopped_at, now)}`;
        const ran = ((first === null) || (first.ran_ms === null)) ? '' : `It ran ${format_ms(first.ran_ms)}. `;
        const sleeps = (view.policy.start !== 'always') ? ' A visit still wakes it.' : '';
        return {tone: 'idle', icon: 'stop', title: `Stopped by you${when}`, text: `${ran}It stays stopped until you start it; a Save or its machine coming back does not start it.${sleeps}`, lines: [], progress: null, action: ''};
    }
    return null;
}

// How it stands until what is done with it is done: it may run through it, as while its new version
// is fetched
function until_said({phase, publish})
{
    if (phase === 'running') {
        return 'It runs as it did meanwhile.';
    }
    return (publish.port === null) ? 'It is up as soon as its program runs.' : `It is up once it answers on port ${publish.port}.`;
}

function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export default service_note_said;
