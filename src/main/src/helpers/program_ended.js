const format_seconds = require('../../../helpers/format_seconds');
const instance_stopped = require('./instance_stopped');
const log_event = require('./log_event');
const program_said_last = require('./program_said_last');

const FIRST_RESTART_MS = 1000;
const LONGEST_RESTART_MS = 30000;
const SETTLED_MS = 30000;

// A program stopped by itself on its machine, and the agent said so. The instance is marked for
// what it is now, and the restart policy decides what follows — a program that was asked to
// stop is simply stopped, and nothing follows.
//
// A program that ends at once says so in one piece with the answer to its start, and what waits
// for that answer runs after both are read. Its end is taken after that too: taken before, the
// start went on to call it running, for good.
function program_ended(app, remote, message)
{
    const instance = instance_find(app, remote, message);
    if ((instance !== undefined) && instance.start_under_way) {
        setImmediate(end_take, app, remote, message);
        return;
    }
    end_take(app, remote, message);
}

function instance_find(app, remote, message)
{
    const service = app.service_by_name[String(message.service)];
    if ((service === undefined) || (service.type !== 'shell')) {
        return undefined;
    }
    return service.state.instances.find(v => (v.slot === message.slot) && (v.remote === remote.name));
}

function end_take(app, remote, message)
{
    const service = app.service_by_name[String(message.service)];
    const instance = instance_find(app, remote, message);
    if ((instance === undefined) || (instance.phase === 'stopped')) {
        return;
    }

    // The end of the program before this one, seen late (agent_program_follow): the one that
    // starts or runs now has not ended. An older agent does not name the program that ended.
    if ((message.pid !== undefined) && (message.pid !== instance.pid) && (instance.asked_to_stop === false)) {
        return;
    }
    program_said_last(app, remote, message);
    if (instance.start_under_way && Array.isArray(message.said)) {
        instance.ended_said = message.said.filter(v => typeof v === 'string');
    }
    const code = (message.code === undefined) ? null : message.code;
    const signal = (message.signal === undefined) ? null : message.signal;

    // How long it was up, read before instance_stopped empties its clock. One that ended on its
    // way up was not up at all.
    const ran_ms = ((instance.phase === 'starting') || (instance.started_at === null)) ? 0 : (Date.now() - instance.started_at);
    instance.pid = null;
    instance.exit = exit_from_end(code, signal);
    if (instance.start_under_way && (instance.phase === 'starting') && (instance.asked_to_stop === false) && (code !== 0)) {
        // It failed on its way up: nothing is going to answer, so the start fails now, with
        // this as its reason (wait_http_answer), as a start that failed; the restart policy
        // follows as for any program that stopped by itself (restart_now)
        instance.ended_starting = (instance.exit === null) ? 'an unknown code' : instance.exit;
    }
    else if ((code === 0) || (signal !== null)) {
        instance_stopped(instance);
    }
    else {
        instance.ran_ms = (instance.started_at === null) ? null : (Date.now() - instance.started_at);
        instance.phase = 'failed';
        instance.upstream = null;
        instance.stopped_at = Date.now();
    }
    if (instance.asked_to_stop || (restart_wanted(service, code) === false)) {
        return;
    }
    if (ran_ms > SETTLED_MS) {
        instance.restarts = 0;
    }
    const wait_ms = Math.min(FIRST_RESTART_MS*Math.pow(2, instance.restarts), LONGEST_RESTART_MS);
    if (instance.restarts === 0) {
        instance.restarts_since = Date.now();
    }
    instance.restarts++;
    instance.restart_at = Date.now() + wait_ms;
    log_event(app, 'program_restart_wait', {service: service.name, in: format_seconds(wait_ms), restart: instance.restarts});
    instance.restart_timer = setTimeout(function () {
        // A timer that is not null is one still waiting: that is how a service is seen to be
        // meant to be up while it pauses between restarts
        instance.restart_timer = null;
        instance.restart_at = null;
        restart_now(app, service, instance);
    }, wait_ms);
    instance.restart_timer.unref();
}

// What a program ended with, "code 1" or "SIGKILL"; null when nobody knows: it could not be
// run at all, or its agent took it back and found it gone
function exit_from_end(code, signal)
{
    if (signal !== null) {
        return signal;
    }
    return (code === null) ? null : `code ${code}`;
}

function restart_wanted(service, code)
{
    if (service.policy.restart === 'always') {
        return true;
    }
    return (service.policy.restart === 'on_failure') && (code !== 0);
}

function restart_now(app, service, instance)
{
    // instance_start requires the drivers, and one of them asks for this file
    const instance_start = require('./instance_start');
    if (service.state.stop_promise !== null) {
        return;
    }
    // A start still under way is the one the program ended in: instance_start would give it
    // back as it is, and no restart would come. The restart is the start after it.
    const before = (instance.start_promise === null) ? Promise.resolve() : instance.start_promise.catch(() => null);
    const promise = before.then(function () {
        if (service.state.stop_promise !== null) {
            return null;
        }
        return instance_start(app, service, instance);
    });
    promise.catch(function () {
        // instance_start wrote why it failed; this catch only keeps the rejection quiet
    });
}

module.exports = program_ended;
