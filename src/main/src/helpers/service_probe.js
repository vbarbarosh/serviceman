const agent_reset = require('./agent_reset');
const docker_probe = require('./docker_probe');
const instance_gone = require('./instance_gone');
const log_event = require('./log_event');
const remote_candidates = require('./remote_candidates');
const service_never_started = require('./service_never_started');
const service_waits_for_remote = require('./service_waits_for_remote');
const shell_probe_on = require('./shell_probe_on');

// On boot: instances that are already up stay up, with their idle clocks started now and the
// time they came up as the last serviceman wrote it down. An instance the link lost and found
// again keeps its clocks: the container never stopped. One a visit started before it was found
// here, or that runs while another of its machines dials in, is left as it is: taken up again
// it would lose the connections its answers come on, one on its way up would be asked before it
// listens, and one on its way down would be given the next visitor.
async function service_probe(app, service)
{
    if (service_never_started(service) || service_waits_for_remote(app, service)) {
        return;
    }
    for (const instance of service.state.instances) {
        const found = await found_anywhere(app, service, instance);
        const started_before = instance.started_before;
        instance.started_before = null;
        if (found === null) {
            // It was out of reach, and now that it can be looked at, it is not there
            if (instance.phase === 'lost') {
                instance_gone(app, service, instance, 'it was not there once its machine was back');
            }
            continue;
        }
        if (['running', 'starting', 'stopping'].includes(instance.phase)) {
            if (started_before !== null) {
                instance.started_at = started_before;
            }
            continue;
        }
        if ((instance.phase !== 'lost') || (instance.last_activity_at === null)) {
            instance.started_at = (started_before === null) ? Date.now() : started_before;
            instance.last_activity_at = Date.now();
        }
        instance.phase = 'running';
        // It is up, so whatever went wrong last time is history — a running service with an
        // old error on its page is a service somebody goes looking for a fault in
        instance.last_error = null;
        service.state.last_error = null;
        instance.remote = found.remote.name;
        instance.upstream = found.upstream;
        // Reached through the link of the machine it was found on — the pool it had was for
        // wherever it ran before, or for nowhere
        agent_reset(app, service, instance);
        log_event(app, 'service_adopt_ok', {service: service.name, instance: instance.slot, remote: found.remote.name, upstream: (found.upstream === null) ? 'none' : `${found.upstream.host}:${found.upstream.port}`});
    }
}

// A container of this instance may be on any machine the service is allowed to run on; the
// first one that has it keeps it, and that is where the instance now lives
// Where it runs, {remote, upstream}, upstream null for a program with no port; null when it
// runs nowhere
async function found_anywhere(app, service, instance)
{
    for (const remote of remote_candidates(app, service)) {
        if (remote.state.phase !== 'online') {
            continue;
        }
        const upstream = await driver_probe(app, remote, service, instance);
        if (upstream !== false) {
            return {remote, upstream};
        }
    }
    return null;
}

// Where it answers on that machine, null for a program with no port; false when it is not there
async function driver_probe(app, remote, service, instance)
{
    if ((service.type === 'docker') || ((service.type === 'shell') && (service.image !== null))) {
        const upstream = await docker_probe(app, remote, service, instance.slot);
        return (upstream === null) ? false : upstream;
    }
    if (service.type === 'shell') {
        return shell_probe_on(app, remote, service, instance);
    }
    return false;
}

module.exports = service_probe;
