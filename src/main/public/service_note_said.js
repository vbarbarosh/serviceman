import clock_of from './clock_of.js';
import format_ms from './format_ms.js';
import machine_is_new from './machine_is_new.js';
import service_silent from './service_silent.js';
import service_trouble_said from './service_trouble_said.js';

// The lines of its own a note shows, the newest
const LINES_SHOWN = 3;

// What is said of how a service stands where its state's word does not say it all, or null: on its
// way up, stopped by a person, failed, restarting over and over, its remote away, or up with no
// answer. brief is the line beside the state in its head, on every tab, in one place whatever
// comes and goes; the rest is the note at the end of its Overview, a title and a value a line,
// where there is more than that line (is_more). Start and Stop stay in the head.
//
//     view      the service as the status has it
//     remote   the remote it runs on as the status has it ({name, phase, left_at,
//               linked_once}), or null
//     now       the time now, in ms
//
//     {tone: 'acc', icon: 'clock', brief: 'waiting for port 8080', is_more: true,
//      title: 'Starting…, 12s', texts: ['Waiting for port 8080'], lines: ['…'], progress: 0.4,
//      action: 'logs', ports: [8099]}
//
// ports are those it has open in the place of the one it was told, while it starts and once it
// failed: none when it listens there, or when nothing says.
//
// tone is acc, idle, bad or busy; icon clock, stop, bad, again or away; lines the newest it
// printed; progress null when nothing says how far; action logs or ''
function service_note_said(view, machine, now)
{
    // On its way to another remote: the note of its move says how far
    if ((view.move !== undefined) && (view.move.going !== null)) {
        return null;
    }

    // A program runs as one copy: the first says how it went
    const first = (view.instances.length === 0) ? null : view.instances[0];
    const lines = view.said.slice(-LINES_SHOWN);
    if ((machine !== null) && machine_is_new(machine)) {
        return note_of({tone: 'idle', icon: 'away', title: 'Remote not connected'});
    }
    if ((machine !== null) && (machine.phase !== 'online')) {
        const since = ((machine.left_at === null) || (machine.left_at === undefined)) ? '' : `since ${clock_of(machine.left_at, now)}`;
        return note_of({tone: 'busy', icon: 'away', brief: since, title: `Remote offline ${since}`.trim()});
    }
    const silent = service_silent(view);
    if ((silent.length > 0) && (view.doing === null)) {
        const {detail} = silent[0].answer;
        return note_of({tone: 'bad', icon: 'bad', brief: small(detail), title: capital(service_trouble_said(view, [], now)), texts: [capital(detail)], action: (view.type === 'external') ? '' : 'logs'});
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
        return note_of({tone: 'busy', icon: 'again', brief: `${how}${ran}, ${next}`, title: `${first.restarts} restarts${since}, ${next}`, texts: [`Last: ${how}${ran}`], lines, action: 'logs'});
    }

    // On its way up or failed, and listening somewhere else than it was told to: a port that would
    // answer is offered by itself, the words are for an address that would not
    const listens = ((first === null) || (first.listens === undefined)) ? null : first.listens;
    const ports = (listens === null) ? [] : listens.ports;
    const elsewhere = ((listens === null) || (ports.length > 0)) ? '' : capital(listens.text);

    // A new version or an image on its way is said the same way, its copy shown in the note
    const has_copy = (view.copy !== null) && (view.copy !== undefined);
    if ((view.phase === 'starting') || (view.doing !== null) || has_copy) {
        // On its way up, what it waits for is the text, not the title; other work is the title
        const doing = ((view.doing === null) || (view.phase === 'starting')) ? null : view.doing;
        const word = (doing === null) ? (has_copy ? 'Updating…' : 'Starting…') : capital(doing);
        const far = ((first === null) || (first.starting_ms === null)) ? '' : `, ${format_ms(first.starting_ms)}`;
        const text = (view.progress_text !== null) ? view.progress_text : until_said(view);
        const percent = (view.progress === null) ? '' : `${Math.round(view.progress*100)}%`;
        return note_of({tone: 'acc', icon: 'clock', brief: joined([small(text), percent]), is_more: has_copy, title: `${word}${far}`, texts: [text, elsewhere], lines, progress: view.progress, action: 'logs', ports});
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
        return note_of({tone: 'bad', icon: 'bad', brief: joined([how || small(why)].concat(facts)), title, texts: [capital(joined(facts)), why, elsewhere], lines, action: 'logs', ports});
    }
    if ((view.phase === 'stopped') && (view.held === true)) {
        const when = (view.stopped_at === null) ? '' : `at ${clock_of(view.stopped_at, now)}`;
        const ran = ((first === null) || (first.ran_ms === null)) ? '' : `ran ${format_ms(first.ran_ms)}`;
        return note_of({tone: 'idle', icon: 'stop', brief: joined([when, ran]), title: `Stopped ${when}`.trim()});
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

// A note with what it says nothing of left empty. It has more than its line when it is of a
// failure, or has lines, a bar or a port to show
function note_of({texts = [], ...said})
{
    const out = Object.assign({brief: '', lines: [], progress: null, action: '', ports: [], is_more: false}, said, {texts: texts.filter(v => (v !== ''))});
    out.is_more = out.is_more || (out.tone === 'bad') || (out.lines.length > 0) || (out.progress !== null) || (out.ports.length > 0);
    return out;
}

function joined(parts)
{
    return parts.filter(v => (v !== '')).join(', ');
}

function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

// A text as it goes on after a state's word; one that begins with a name in capitals stays
function small(text)
{
    return /^[A-Z][a-z ]/.test(text) ? text.slice(0, 1).toLowerCase() + text.slice(1) : text;
}

export default service_note_said;
