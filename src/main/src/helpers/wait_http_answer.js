const format_seconds = require('../../../helpers/format_seconds');
const http = require('http');
const listens_said = require('./listens_said');
const log_event = require('./log_event');
const program_container_look = require('./program_container_look');
const service_listens = require('./service_listens');
const service_said = require('./service_said');
const service_tail = require('./service_tail');
const tail_new = require('./tail_new');
const timers = require('timers/promises');

const ATTEMPT_TIMEOUT_MS = 2000;
const INTERVAL_MS = 250;
const PROBE_AGENT = 'serviceman-probe';
const SLOW_AFTER_MS = 10000;

// How often the wait brings the service's own output to whoever is watching it, and how much
// of it. Often enough to look alive, rarely enough not to be a log.
const SAY_EVERY_MS = 3000;
const TAIL_LINES = 10;

// A container that accepts connections is not a service that answers. docker publishes the
// port before the app inside binds it, and a probe that only opens a socket is answered by
// docker itself — so the service is called ready while the first visitor gets a reset.
//
// This asks for a page instead, and waits for an answer. Any answer counts: a 404 or a 500 is
// still something inside speaking HTTP. It goes through the very pool the requests will use,
// so a service on a remote is probed down its own tunnel.
//
// What it is waiting for is the step the page shows, unless something bigger is under way —
// a new version put in place — whose words the page keeps, and which this neither covers nor
// clears. A service that listens on another port than it was told is told apart from a slow one:
// the step says which, and so does the failure.
async function wait_http_answer(app, service, instance, upstream, timeout_ms)
{
    const doing = {said: null, asking: null};
    try {
        const out = await wait_answer(app, service, instance, upstream, timeout_ms, doing);

        // It answers: what else it listens on is its own business
        instance.listens = null;
        return out;
    }
    finally {
        if ((doing.said !== null) && (service.state.doing === doing.said)) {
            service.state.doing = null;
        }
    }
}

async function wait_answer(app, service, instance, upstream, timeout_ms, doing)
{
    const time0 = Date.now();
    const deadline = time0 + timeout_ms;
    let slow = false;
    // A start that is over in a moment says nothing at all: the first word comes only once
    // the wait has lasted long enough to be worth a word
    let said_at = time0;
    let reason_said = null;
    for (;;) {
        const answer = await ask(instance, upstream);
        if (answer.status !== null) {
            return answer.status;
        }
        const over = (Date.now() >= deadline);
        if (over) {
            await listens_ask(app, service, instance, doing);
        }
        const elsewhere = listens_said(service, instance.listens);
        const reason = (elsewhere === null) ? answer.reason : elsewhere.text;
        const hint = (elsewhere === null) ? port_hint(service) : '';
        if (over) {
            throw new Error(`nothing answered on ${upstream.host}:${upstream.port} — ${reason}${hint}`);
        }
        // Stopped on its way up: nothing is going to answer
        if (instance.asked_to_stop) {
            throw new Error(`${service.name}: it was stopped before it answered`);
        }
        // Its program ended on its way up (program_ended): nothing is going to answer either
        if (instance.ended_starting !== null) {
            instance.listens = null;
            throw new Error(`${service.name}: its program ended (${instance.ended_starting}) before anything answered on ${upstream.host}:${upstream.port}${end_hint(instance.ended_starting)}`);
        }
        // What is being waited for is the step the page shows, beside its own clock — not a
        // line of the story every few seconds, which would bury what the service itself says.
        // It becomes a line once, and again when the reason changes: a reset turning into a
        // refusal is news, the same refusal for a minute is not.
        if ((service.state.doing === null) || (service.state.doing === doing.said)) {
            doing.said = `waiting for an answer on ${upstream.host}:${upstream.port} — ${reason}`;
            service.state.doing = doing.said;
        }
        if (Date.now() - said_at > SAY_EVERY_MS) {
            said_at = Date.now();
            if (reason !== reason_said) {
                reason_said = reason;
                service_said(app, {service: service.name, text: `waiting for an answer on ${upstream.host}:${upstream.port} — ${reason}`});
            }
            await tail_say(app, service, instance);
            await ended_look(app, service, instance);

            // Not waited for: the service may answer while its machine looks
            listens_ask(app, service, instance, doing);
        }
        if ((slow === false) && (Date.now() - time0 > SLOW_AFTER_MS)) {
            slow = true;
            log_event(app, 'service_start_slow', {
                service: service.name,
                instance: instance.slot,
                upstream: `${upstream.host}:${upstream.port}`,
                waiting: format_seconds(Date.now() - time0),
                reason,
                hint: hint.replace(/^ — /, ''),
            });
        }
        await timers.setTimeout(INTERVAL_MS);
    }
}

// Where it does listen (service_listens), kept on its instance for the page; asked once at a time
function listens_ask(app, service, instance, doing)
{
    if (doing.asking === null) {
        doing.asking = listens_read(app, service, instance).finally(function () {
            doing.asking = null;
        });
    }
    return doing.asking;
}

async function listens_read(app, service, instance)
{
    const began_at = instance.began_at;
    try {
        const listens = await service_listens(app, service, instance);

        // The start may be over by now, or another one be under way
        if ((instance.phase === 'starting') && (instance.began_at === began_at)) {
            instance.listens = listens;
        }
    }
    catch {
        // Its machine or docker is not answering; the wait itself is what matters here
    }
}

// The service's own words while it comes up, said once each: its container's log. A program with
// no container has each of its lines sent as it prints it (agent_program_follow)
async function tail_say(app, service, instance)
{
    if ((service.type === 'shell') && (service.image === null)) {
        return;
    }
    try {
        const lines = await service_tail(app, service, instance, TAIL_LINES);
        for (const line of tail_new(lines, instance.tail_said)) {
            instance.tail_said = line;
            service_said(app, {service: service.name, text: line});
        }
    }
    catch {
        // Whatever holds the output is not answering; the wait itself is what matters here
    }
}

// Its program ended in its container meanwhile: the wait is over at its next look
async function ended_look(app, service, instance)
{
    try {
        await program_container_look(app, service, instance);
    }
    catch {
        // Its machine or docker is not answering; the wait itself is what matters here
    }
}

function ask(instance, upstream)
{
    return new Promise(function (resolve) {
        const request = http.request({
            host: upstream.host,
            port: upstream.port,
            method: 'GET',
            path: '/',
            agent: instance.agent,
            headers: {'user-agent': PROBE_AGENT},
        }, function (answer) {
            // The body is nobody's business here, but it has to be read for the socket to
            // go back to the pool the requests will take it from
            answer.resume();
            resolve({status: answer.statusCode, reason: null});
        });
        request.setTimeout(ATTEMPT_TIMEOUT_MS, function () {
            request.destroy();
        });
        request.on('error', function (error) {
            resolve({status: null, reason: error.message});
        });
        request.end();
    });
}

// What the shell's own two codes mean, the ones a command line gets before its program runs
function end_hint(how)
{
    if (how === 'code 126') {
        return ' — the command is there but cannot be run: is it executable?';
    }
    if (how === 'code 127') {
        return ' — the command was not found';
    }
    return '';
}

// The one mistake that looks exactly like a slow start
function port_hint(service)
{
    if ((service.port === undefined) || (service.port === null)) {
        return '';
    }
    return ` — is publish.port (${service.port}) the port it listens on inside?`;
}

wait_http_answer.end_hint = end_hint;

module.exports = wait_http_answer;
