import clock_of from './clock_of.js';
import format_ms from './format_ms.js';
import machine_is_new from './machine_is_new.js';
import service_silent from './service_silent.js';
import service_trouble_said from './service_trouble_said.js';

// The lines of its own a note shows, the newest
const LINES_SHOWN = 3;

// What the note under a service's head says of how it stands, or null when the head says it
// all: on its way up, stopped by a person, failed, restarting over and over, its machine away, or
// up with no answer. A title, and a value a line under it; Start and Stop stay in the head.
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
//     {tone: 'acc', icon: 'clock', title: 'Starting…, 12s', texts: ['Waiting for port 8080'],
//      lines: ['…'], progress: 0.4, action: 'logs', ports: [8099]}
//
// ports are those it has open in the place of the one it was told, while it starts and once it
// failed: none when it listens there, or when nothing says.
//
// tone is acc, idle, bad or busy; icon clock, stop, bad, again or away; lines the newest it
// printed; progress null when nothing says how far; action logs, machine or ''
function service_note_said(view, machine, now, {lines_below = false, fields_below = false} = {})
{
    // A program runs as one copy: the first says how it went
    const first = (view.instances.length === 0) ? null : view.instances[0];
    const lines = lines_below ? [] : view.said.slice(-LINES_SHOWN);
    const to_logs = lines_below ? '' : 'logs';
    if ((machine !== null) && machine_is_new(machine)) {
        return note_of({tone: 'idle', icon: 'away', title: 'Machine not connected', texts: ['Install the agent'], action: 'machine'});
    }
    if ((machine !== null) && (machine.phase !== 'online')) {
        const since = ((machine.left_at === null) || (machine.left_at === undefined)) ? '' : ` since ${clock_of(machine.left_at, now)}`;
        return note_of({tone: 'busy', icon: 'away', title: `Machine offline${since}`, action: 'machine'});
    }
    const silent = service_silent(view);
    if ((silent.length > 0) && (view.doing === null)) {
        return note_of({tone: 'bad', icon: 'bad', title: capital(service_trouble_said(view, [], now)), texts: [capital(silent[0].answer.detail)], action: (view.type === 'external') ? '' : 'logs'});
    }
    if ((view.type === 'external') || (view.type === 'files')) {
        return null;
    }

    // Restarting over and over: waiting for its next try, or on its way up again after one
    const again = (first !== null) && (first.restarts > 1) && ((first.next_try_ms !== null) || (view.phase === 'starting'));
    if (again) {
        const next = (first.next_try_ms === null) ? 'restarting' : `next try in ${format_ms(first.next_try_ms)}`;
        const how = (first.exit === null) ? 'exited' : `exit ${first.exit}`;
        const ran = (first.ran_ms === null) ? '' : ` after ${format_ms(first.ran_ms)}`;
        const since = ((first.restarts_since === null) || (first.restarts_since === undefined)) ? '' : ` since ${clock_of(first.restarts_since, now)}`;
        return note_of({tone: 'busy', icon: 'again', title: `${first.restarts} restarts${since}, ${next}`, texts: [`Last: ${how}${ran}`], lines, action: to_logs});
    }

    // On its way up or failed, and listening somewhere else than it was told to: a port that would
    // answer is offered by itself, the words are for an address that would not
    const listens = ((first === null) || (first.listens === undefined)) ? null : first.listens;
    const ports = (listens === null) ? [] : listens.ports;
    const elsewhere = ((listens === null) || (ports.length > 0)) ? '' : capital(listens.text);

    // A new version or an image on its way is said the same way, its copy shown in the note
    const has_copy = (view.copy !== null) && (view.copy !== undefined);
    if ((view.phase === 'starting') || (view.doing !== null) || has_copy) {
        const says_more = has_copy || (view.progress !== null) || (view.progress_text !== null) || (listens !== null);
        if (fields_below && (view.phase === 'starting') && (says_more === false)) {
            return null;
        }

        // On its way up, what it waits for is the text, not the title; other work is the title
        const doing = ((view.doing === null) || (view.phase === 'starting')) ? null : view.doing;
        const word = (doing === null) ? (has_copy ? 'Updating…' : 'Starting…') : capital(doing);
        const far = ((first === null) || (first.starting_ms === null)) ? '' : `, ${format_ms(first.starting_ms)}`;
        const text = (view.progress_text !== null) ? view.progress_text : until_said(view);
        return note_of({tone: 'acc', icon: 'clock', title: `${word}${far}`, texts: [text, elsewhere], lines, progress: view.progress, action: to_logs, ports});
    }
    if (view.phase === 'failed') {
        const is_ended = (first !== null) && (first.exit !== null);
        const ended = ((first === null) || (first.stopped_at === null) || (first.stopped_at === undefined)) ? view.stopped_at : first.stopped_at;
        const facts = [
            (ended === null) ? '' : `at ${clock_of(ended, now)}`,
            (view.failures > 1) ? `${view.failures} failed starts` : '',
            view.gave_up ? 'no more retries' : '',
            ((first !== null) && (first.next_try_ms !== null)) ? `next try in ${format_ms(first.next_try_ms)}` : '',
        ];

        // Its own lines say why best. One that did not end, or printed none, has serviceman's reason,
        // its name taken off the front
        const reason = ((view.error === null) || (view.error === undefined)) ? '' : capital(view.error.replace(`${view.name}: `, '').replace(/; gave up after \d+ failed starts?$/, ''));
        const why = ((listens !== null) || (is_ended && (lines.length > 0))) ? '' : reason;
        const how = (listens === null) ? (is_ended ? `exit ${first.exit}` : '') : `no response on port ${view.publish.port}`;
        const title = (how === '') ? 'Failed' : `Failed: ${how}`;
        return note_of({tone: 'bad', icon: 'bad', title, texts: [capital(facts.filter(v => (v !== '')).join(', ')), why, elsewhere], lines, action: to_logs, ports});
    }
    if ((view.phase === 'stopped') && (view.held === true)) {
        const when = (view.stopped_at === null) ? '' : ` at ${clock_of(view.stopped_at, now)}`;
        const ran = ((first === null) || (first.ran_ms === null)) ? '' : `Ran ${format_ms(first.ran_ms)}`;
        const wakes = (view.policy.start === 'always') ? '' : 'Starts on a request';
        return note_of({tone: 'idle', icon: 'stop', title: `Stopped${when}`, texts: [ran, wakes]});
    }
    return null;
}

// How it stands until what is done with it is done: it may run through it, as while its new version
// is fetched
function until_said({phase, publish})
{
    if (phase === 'running') {
        return 'Still running';
    }
    if (phase !== 'starting') {
        return 'Not running';
    }
    return (publish.port === null) ? '' : `Waiting for port ${publish.port}`;
}

// A note with what it says nothing of left empty
function note_of({texts = [], ...said})
{
    return Object.assign({lines: [], progress: null, action: '', ports: []}, said, {texts: texts.filter(v => (v !== ''))});
}

function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export default service_note_said;
