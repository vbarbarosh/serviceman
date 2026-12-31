// What a pool of copies is, by what any of them is, as service_phase has it: the first of these
const POOL_ORDER = ['running', 'starting', 'failed', 'away'];
// What a phase in memory is here; a stopped copy is asleep or stopped, by why it stopped
const STATE_BY_PHASE = {running: 'running', stopping: 'running', starting: 'starting', failed: 'failed', lost: 'away'};
const RUNNING = {state: 'running', why: ''};
const STARTING = {state: 'starting', why: ''};
const BY_HAND = {state: 'stopped', why: 'by hand'};
// What a copy is while it does not run and nothing went wrong
const AT_REST = ['asleep', 'stopped'];
// A program that ran for less was not up yet when it ended: its restarts are counted in a row
// (program_ended), and the next one comes half a minute later at the most
const SETTLED_MS = 30000;
const NEXT_TRY_MS = 60000;

// When a service ran, slept, failed or was out of reach, in spans that follow one another, from
// what serviceman's own log says of it and of the services beside it (uptime_events_read).
//
//     events       every service's, in order
//     name         the service as it is called now: what it did under another name before is its
//                  own, and what an earlier service of its name did is not
//     since, until the time asked for, in ms
//     known_since  when the log begins, or null when it began before `since`
//     rest         how it stands when nothing runs, {state, why}: asleep, or stopped where it
//                  never sleeps
//     copies       its copies as they stand in memory now, {slot, phase, remote, began_at,
//                  started_at, stopped_at}, null where there is none: where the log says
//                  otherwise, they are right
//     held         whether it was stopped by hand, and waits for its Start
//
//     out          [{since, until, state, why}], state running, starting, asleep, stopped, failed,
//                  away (its machine), off (serviceman itself) or unknown (before the log
//                  begins), why in words or ''. A program that ended over and over is one span,
//                  failed, with `starts`, how many times it was started. One made later than
//                  `since` has its first span then.
function service_uptime_spans(events, {name, since, until, known_since, rest, copies, held})
{
    let is_ended = false;

    const {own, made_at} = own_events(events, name);
    const slots = new Map();
    const covers = (known_since === null) ? [] : [{since: -Infinity, until: known_since, state: 'unknown', why: ''}];
    for (const event of own) {
        if (event.sender === 'serviceman_end_ok') {
            is_ended = true;
            continue;
        }
        if (event.sender === 'serviceman_begin') {
            if (event.before_ms !== null) {
                covers.push({since: event.before_ms, until: event.at, state: 'off', why: is_ended ? 'it was stopped' : 'no line from it: it was killed, or its computer went down'});
            }
            is_ended = false;
        }
        else if (event.sender === 'serviceman_slept') {
            covers.push({since: Date.parse(event.since), until: event.at, state: 'off', why: 'its computer slept'});
        }
        event_take(slots, event, rest);
    }
    memory_take(slots, copies, until, rest, held);
    const spans = spans_covered(spans_of_pool(slots, until), covers);
    return failures_joined(spans_cut(spans, Math.max(since, (made_at === null) ? since : made_at), until));
}

// The events of one service, and of serviceman, since it was made: {own, made_at}, made_at null
// for one made before all of them. Read from now back: until it was renamed it is found under
// the name it had, and before it was made, or another of its name removed, nothing is its own.
function own_events(events, name)
{
    let now_called = name;
    let made_at = null;

    const own = [];
    for (const event of events.toReversed()) {
        if ((event.change === 'renamed') && (event.name === now_called)) {
            now_called = event.service;
            continue;
        }
        if ((event.service !== undefined) && (event.service !== now_called)) {
            continue;
        }
        if (['new', 'removed', 'renamed'].includes(event.change)) {
            made_at = event.at;
            break;
        }
        own.push(event);
    }
    return {own: own.reverse(), made_at};
}

// One event as it changes what is known of the copies, by their slot. What is known of one:
//
//     changes    what it was from when on, [{at, state, why}]; state is null while nothing says
//                it, and what comes next does (copy_settle)
//     remote     the machine it runs on, or null
//     stopping   why it is asked to stop, while it is; null else
//     program    the group its program's lines are in, '' until the program of this start
//                begins, null where that start is not known
//     ended      how its program ended before its start was over, {state, why}, or null
//     is_gone    whether it was only found gone, and its program's end may still say why
function event_take(slots, event, rest)
{
    if (event.sender === 'serviceman_begin') {
        copies_forget(slots, event.at, 'it was gone when serviceman came back');
        return;
    }
    if (event.change === 'changed') {
        copies_forget(slots, event.at, 'its definition changed');
        return;
    }
    if (event.sender === 'remote_service_lost') {
        machine_lost(slots, event);
        return;
    }
    if (event.sender === 'serviceman_slept') {
        return;
    }
    const copy = copy_of(slots, (event.instance === undefined) ? '1' : event.instance);
    switch (event.sender) {
    case 'service_start_begin':
        copy_settle(copy, rest);
        copy_change(copy, event.at, STARTING);
        Object.assign(copy, {remote: null, stopping: null, program: '', ended: null, is_gone: false});
        break;
    case 'program_begin':
        copy.program = event.group;
        break;
    case 'service_start_end_ok':
        copy_settle(copy, STARTING);
        copy_change(copy, event.at, RUNNING);
        copy.remote = event.remote;
        if (copy.ended !== null) {
            copy_change(copy, event.at, copy.ended);
        }
        break;
    case 'service_start_end_error':
        // One with no count of failures was stopped on its way up: its stop says the rest
        if (event.failures !== undefined) {
            copy_settle(copy, STARTING);
            copy_change(copy, event.at, {state: 'failed', why: event.reason});
        }
        break;
    case 'service_stop_begin':
        copy_settle(copy, RUNNING);
        copy.stopping = event.reason;
        break;
    case 'service_stop_end_ok':
        copy_settle(copy, RUNNING);

        // Stopped a second time, once what a start had begun came up: the first stop says why
        if (AT_REST.includes(copy_state(copy)) === false) {
            copy_change(copy, event.at, rest_from_reason(copy.stopping));
        }
        copy.stopping = null;
        break;
    case 'service_stop_end_error':
        copy_settle(copy, RUNNING);
        copy_change(copy, event.at, {state: 'failed', why: event.reason});
        copy.stopping = null;
        break;
    case 'service_adopt_ok':
        copy_settle(copy, RUNNING);
        copy_change(copy, event.at, RUNNING);
        Object.assign(copy, {remote: event.remote, stopping: null, program: null, is_gone: false});
        break;
    case 'service_gone':
        // Asked of on its way down, it does not answer: its stop says why it went
        if (copy.stopping === null) {
            copy_settle(copy, RUNNING);
            copy_change(copy, event.at, {state: 'stopped', why: event.reason});
            copy.is_gone = true;
        }
        break;
    case 'program_end':
        program_end_take(copy, event);
        break;
    }
}

// A program that ended by itself, as its agent says it. The end of the program before this one,
// seen late, is in that one's group; and one asked to stop is said by its stop.
function program_end_take(copy, event)
{
    if ((copy.stopping !== null) || ((copy.program !== null) && (event.group !== copy.program))) {
        return;
    }
    const is_well = (event.how === 'code 0') || /^SIG[A-Z0-9]+$/.test(event.how);
    const ended = {state: is_well ? 'stopped' : 'failed', why: `it ended by itself: ${event.how}`};
    if (copy_state(copy) === 'starting') {
        // One that ends at once: its start, over a moment later, says it came up
        copy.ended = ended;
        return;
    }
    if (copy.is_gone) {
        // A visitor found it gone first, and that stands; how it ended says more than what the
        // visitor met
        copy.changes[copy.changes.length - 1].why = ended.why;
        return;
    }
    copy_settle(copy, RUNNING);
    if (['running', 'away'].includes(copy_state(copy))) {
        copy_change(copy, event.at, ended);
    }
}

// The line names the service and the machine that went, and no copy: those that ran there, or
// one that must have, where nothing was said of any yet
function machine_lost(slots, event)
{
    if (slots.size === 0) {
        copy_of(slots, '1');
    }
    const there = Array.from(slots.values()).filter(v => (AT_REST.includes(copy_state(v)) === false) && [null, event.remote].includes(v.remote));
    const known = there.filter(v => (copy_state(v) !== null));
    for (const copy of ((known.length === 0) ? there : known)) {
        copy_settle(copy, RUNNING);
        copy_change(copy, event.at, {state: 'away', why: event.remote});
    }
}

// From now on nothing is known of the copies, serviceman having begun anew, until a line says
// something: one found running ran on; one started did not run, and is as it was at rest before,
// or `gone`
function copies_forget(slots, at, gone)
{
    for (const copy of slots.values()) {
        const last = copy.changes[copy.changes.length - 1];
        if (last.state === null) {
            continue;
        }
        const at_rest = AT_REST.includes(last.state) ? {state: last.state, why: last.why} : {state: 'stopped', why: gone};
        copy.changes.push({at, state: null, why: '', at_rest: (last.state === 'failed') ? null : at_rest});
        Object.assign(copy, {remote: null, stopping: null, program: null, ended: null, is_gone: false});
    }
}

// How the copies stand in memory, which is right where the log says otherwise: a line that was
// never written, or is on its way to the file
function memory_take(slots, copies, until, rest, held)
{
    const gone = Array.from(slots.keys()).filter(v => copies.every(vv => (String(vv.slot) !== v)));
    const stopped = gone.map(v => ({slot: v, phase: 'stopped', remote: null, began_at: null, started_at: null, stopped_at: null}));
    for (const item of copies.concat(stopped)) {
        const copy = copy_of(slots, String(item.slot));
        const state = STATE_BY_PHASE[item.phase];

        // Its program may have ended before its stop is over: why it stops is said already
        const rest_now = (copy.stopping === null) ? rest : rest_from_reason(copy.stopping);
        const at_rest = held ? BY_HAND : rest_now;
        const now = (state === undefined) ? at_rest : {state, why: ((state === 'away') && (item.remote !== null)) ? item.remote : ''};
        copy_settle(copy, ['running', 'away'].includes(state) ? now : at_rest);
        if ((state === undefined) ? AT_REST.includes(copy_state(copy)) : (copy_state(copy) === state)) {
            continue;
        }
        const known_at = {running: item.started_at, starting: item.began_at, failed: item.stopped_at, stopped: item.stopped_at}[item.phase];
        const at = known_at ?? until;
        copy.changes = copy.changes.filter(v => (v.at < at));
        copy_change(copy, at, now);
    }
}

function copy_of(slots, slot)
{
    if (slots.has(slot) === false) {
        slots.set(slot, {changes: [{at: 0, state: null, why: '', at_rest: null}], remote: null, stopping: null, program: null, ended: null, is_gone: false});
    }
    return slots.get(slot);
}

function copy_state(copy)
{
    return copy.changes[copy.changes.length - 1].state;
}

function copy_change(copy, at, {state, why})
{
    // A clock set back does not take the order from the lines
    const last = copy.changes[copy.changes.length - 1];
    copy.changes.push({at: Math.max(at, last.at), state, why});
}

// What was not known up to now is: `found`, or, for a copy that did not run, as it was at rest
// before
function copy_settle(copy, found)
{
    const last = copy.changes[copy.changes.length - 1];
    if (last.state === null) {
        const {state, why} = (AT_REST.includes(found.state) && (last.at_rest !== null)) ? last.at_rest : found;
        Object.assign(last, {state, why});
    }
}

function rest_from_reason(reason)
{
    if (reason === 'asked from the control page') {
        return BY_HAND;
    }
    const why = (reason === null) ? '' : reason;
    return {state: why.startsWith('idle ') ? 'asleep' : 'stopped', why};
}

// The copies together, one span after another, from the first moment there is
function spans_of_pool(slots, until)
{
    const changes = Array.from(slots.values()).flatMap(v => v.changes.map(vv => Object.assign({copy: v}, vv)));
    const now_by_copy = new Map();
    const out = [];
    for (const change of changes.sort((a, b) => a.at - b.at)) {
        now_by_copy.set(change.copy, change);
        const {state, why} = pool_state(Array.from(now_by_copy.values()));
        const last = out[out.length - 1];
        if ((last !== undefined) && (last.state === state) && (last.why === why)) {
            continue;
        }
        if (last !== undefined) {
            last.until = change.at;
        }
        out.push({since: change.at, until, state, why});
    }
    return out;
}

// What the copies are together, with the why of the one that became so last
function pool_state(changes)
{
    const state = POOL_ORDER.find(v => changes.some(vv => (vv.state === v)));
    const same = (state === undefined) ? changes : changes.filter(v => (v.state === state));
    return same.reduce((last, v) => ((v.at >= last.at) ? v : last));
}

// Over the spans what covers them, serviceman's own time off and the time before its log
function spans_covered(spans, covers)
{
    let first = 0;

    const parts = covers.filter(v => (v.until > v.since));
    const over = parts.slice();
    for (const span of spans) {
        let at = span.since;

        while ((first < over.length) && (over[first].until <= at)) {
            first++;
        }
        for (let i = first; (i < over.length) && (over[i].since < span.until); ++i) {
            if (over[i].since > at) {
                parts.push(Object.assign({}, span, {since: at, until: over[i].since}));
            }
            at = Math.max(at, over[i].until);
        }
        if ((at < span.until) || (at === span.since)) {
            parts.push(Object.assign({}, span, {since: at}));
        }
    }
    return parts.sort((a, b) => (a.since - b.since) || (a.until - b.until));
}

// Only what is between two times; of what took no time at all, a start, a failure, a stop, whose
// why is the end of the run before it, and what it is now
function spans_cut(spans, since, until)
{
    const out = [];
    for (const span of spans) {
        const cut = Object.assign({}, span, {since: Math.max(span.since, since), until: Math.min(span.until, until)});
        const is_kept = (span.until === span.since) && (['starting', 'failed', 'stopped'].includes(cut.state) || (span === spans[spans.length - 1]));
        if ((cut.until > cut.since) || (is_kept && (cut.until === cut.since))) {
            out.push(cut);
        }
    }
    return out;
}

// Starts that failed one after another, or whose programs ended before they settled, as one span:
// a program in a loop of restarts makes thousands of them a day
function failures_joined(spans)
{
    const out = [];
    for (let i = 0; i < spans.length;) {
        const tries = tries_from(spans, i);
        if (tries.count < 2) {
            out.push(spans[i]);
            i++;
            continue;
        }
        out.push(Object.assign({}, spans[tries.next - 1], {since: spans[i].since, starts: tries.count}));
        i = tries.next;
    }
    return out;
}

// How many failed tries stand one after another from a span on, and the span after them
function tries_from(spans, first)
{
    let count = 0;
    let next = first;

    for (;;) {
        const [start, ...rest] = spans.slice(next, next + 3);
        const ran = ((rest.length > 0) && (rest[0].state === 'running') && (rest[0].until - rest[0].since < SETTLED_MS)) ? 1 : 0;
        const failed = rest[ran];
        if ((start === undefined) || (start.state !== 'starting') || (failed === undefined) || (is_failure(failed) === false)) {
            return {count, next};
        }
        count++;
        next += ran + 2;
        if (failed.until - failed.since > NEXT_TRY_MS) {
            return {count, next};
        }
    }
}

function is_failure(span)
{
    return (span.state === 'failed') || span.why.startsWith('it ended by itself');
}

module.exports = service_uptime_spans;
