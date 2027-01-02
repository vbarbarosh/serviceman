const agent_reset = require('./agent_reset');
const app_ports_here = require('./app_ports_here');
const app_routes_rebuild = require('./app_routes_rebuild');
const control_tokens_apps_sweep = require('./control_tokens_apps_sweep');
const control_tokens_remotes_sweep = require('./control_tokens_remotes_sweep');
const counters_apply = require('./counters_apply');
const counters_from_service = require('./counters_from_service');
const doors_tell = require('./doors_tell');
const externals_attach = require('./externals_attach');
const forwards_here = require('./forwards_here');
const forwards_tell = require('./forwards_tell');
const instance_stop = require('./instance_stop');
const is_service_up = require('./is_service_up');
const link_send_message = require('../../../helpers/link_send_message');
const log_event = require('./log_event');
const logline_revoke = require('./logline_revoke');
const logline_sweep = require('./logline_sweep');
const mounts_tell = require('./mounts_tell');
const remote_candidates = require('./remote_candidates');
const remote_linked_known = require('./remote_linked_known');
const remote_state = require('./remote_state');
const service_commits = require('./service_commits');
const service_compose_folder = require('./service_compose_folder');
const service_ensure_running = require('./service_ensure_running');
const service_env_kept = require('./service_env_kept');
const service_hold = require('./service_hold');
const service_moves = require('./service_moves');
const service_never_started = require('./service_never_started');
const service_phase = require('./service_phase');
const service_probe = require('./service_probe');
const service_stop = require('./service_stop');
const service_uninstall = require('./service_uninstall');
const service_waits_for_remote = require('./service_waits_for_remote');
const services_held = require('./services_held');
const state_from_service = require('./state_from_service');

// Long enough for the word to leave, and no longer: an agent that heard it is already gone
const BYE_MS = 150;

// What a remote's entry may change without its link: blanked on both sides before they are
// compared
const LINK_KEPT = {title: null, tags: null, logs: null, log_dirs: null, inbound: null};

// A new config lands on the running app: untouched services keep their state, the rest
// start fresh and are reconciled with their containers at the next start
//
//     given  {renamed}: {old name: new name} of a service the save renamed, which is no service
//            removed: what ran under the old name stops, its uninstall line does not run, and
//            its new name starts it on its first visitor
//            {was_up}: the old names of those the save had stopped before it came here, up
//            until then
async function app_apply_config(app, config, given)
{
    const renamed = ((given === undefined) || (given.renamed === undefined)) ? Object.create(null) : given.renamed;
    const out = {restart_needed: false, notes: []};
    function note(text) {
        out.notes.push(text);
        log_event(app, 'config_change', {change: text});
    }
    const was_up = ((given === undefined) || (given.was_up === undefined)) ? [] : given.was_up;
    const running = app.config;
    if (JSON.stringify([config.listen, config.control]) !== JSON.stringify([running.listen, running.control])) {
        out.restart_needed = true;
        note('listen, control: serviceman restart required');
    }
    // The names of the apps are answered on a port opened at the start
    if ((config.apps.dns !== running.apps.dns) || (config.apps.address !== running.apps.address) || ((config.apps.dns !== null) && (config.apps.domain !== running.apps.domain))) {
        out.restart_needed = true;
        note('apps.dns, apps.address, apps.domain: serviceman restart required');
    }
    // Which services run now, or are on their way to: a changed definition takes the old one's
    // place as it was, running or stopped, and a save never starts one that was stopped
    const up = new Set(app.services.filter(v => is_service_up(v)).map(v => v.name).concat(was_up));
    for (const [from, to] of Object.entries(renamed)) {
        if (up.has(from)) {
            up.add(to);
        }
    }
    const was = new Set(app.services.map(v => v.name).concat(Object.values(renamed)));
    const fresh = [];
    const next_services = [];
    // The names that are new services, a rename's new name aside: no token made them yet
    const made = [];

    // The services gone from the config, one renamed aside
    const removed = [];
    // The docker folders whose picked databases changed: their start writes them into the folder
    const repicked = [];
    for (const item of config.services) {
        const old = app.service_by_name[item.name];
        const old_item = running.services.find(v => v.name === item.name);
        if ((old !== undefined) && (JSON.stringify(old_item) === JSON.stringify(item))) {
            next_services.push(old);
            continue;
        }
        const service = Object.assign({}, item, {state: state_from_service(item)});
        const renamed_from = Object.keys(renamed).find(v => (renamed[v] === item.name));
        // A changed definition is the same service: what it served so far stays counted
        if (old !== undefined) {
            counters_apply(service, counters_from_service(old));

            // Its folder is being worked on (service_hold): this one starts after that as well
            service_hold.follow(old, service);
        }
        else if (renamed_from === undefined) {
            made.push(item.name);
        }
        else if (app.service_by_name[renamed_from] !== undefined) {
            // The folder of one renamed is being given the new name: the same
            service_hold.follow(app.service_by_name[renamed_from], service);
        }
        if ((old_item !== undefined) && (service_compose_folder(item) !== null) && (JSON.stringify(old_item.databases) !== JSON.stringify(item.databases))) {
            repicked.push(service);
        }
        next_services.push(service);
        fresh.push(service);
        note((old === undefined) ? `${service.name}: new service` : `${service.name}: definition changed`);
    }
    for (const service of app.services) {
        if (next_services.includes(service)) {
            continue;
        }
        for (const instance of service.state.instances) {
            agent_reset(app, service, instance);
        }
        const renamed_to = Object.hasOwn(renamed, service.name) ? renamed[service.name] : null;
        if ((renamed_to !== null) && config.services.some(v => v.name === renamed_to)) {
            let left = '';
            if ((service_phase(service) !== 'stopped') || service.state.instances.some(v => v.restart_timer !== null)) {
                try {
                    await service_stop(app, service, `renamed to ${renamed_to}`);
                }
                catch (error) {
                    left = `, ${left_said(error)}`;
                }
            }
            services_held.rename(app, service.name, renamed_to);
            service.state.renamed_to = renamed_to;
            note(`${service.name}: renamed to ${renamed_to}${left}`);
        }
        else if (config.services.some(v => v.name === service.name) === false) {
            removed.push(service);
            services_held.set(app, service.name, false);
            service_moves.forget(app, service.name);
            service_commits.forget(app, service.name);
            const done = await service_uninstall(app, service).catch(left_said);
            note(`${service.name}: removed${((done === null) || (done === '')) ? '' : `, ${done}`}`);
        }
        else {
            await copies_left_stop(app, config, service, note);
        }
        // A copy waiting to be started again would be started as this object, which nothing
        // reaches once the new one is in; the new definition starts as its own policy says
        for (const instance of service.state.instances) {
            clearTimeout(instance.restart_timer);
            instance.restart_timer = null;
        }
    }

    // The names that are new remotes; one renamed has had an agent (remote_rename_ties)
    const remotes_made = config.remotes.map(v => v.name).filter(v => (app.remote_by_name[v] === undefined) && (remote_linked_known(app, v) === undefined));
    const replaced = remotes_apply(app, config, note);
    app.config = Object.assign({}, config, {
        listen: running.listen,
        control: running.control,
        path: running.path,
    });
    app.services = next_services;
    control_tokens_apps_sweep(app, made, removed);
    control_tokens_remotes_sweep(app, remotes_made);
    service_env_kept.sweep(app, made);
    // A remote whose definition changed is a new object with a new link; an instance on it
    // held a pool dialling the old one, which is offline for good
    for (const service of app.services) {
        for (const instance of service.state.instances) {
            if ((instance.remote !== null) && replaced.includes(instance.remote)) {
                agent_reset(app, service, instance);
            }
        }
    }
    externals_attach(app, fresh);
    app_routes_rebuild(app);
    // What the remotes were told about Logline, and what their doors route by, may be out of
    // date now
    logline_sweep(app).catch(function (error) {
        log_event(app, 'logline_sweep_error', {reason: error.message});
    });
    doors_tell(app);
    forwards_tell(app);
    forwards_here(app);
    mounts_tell(app);
    // A new app has its own port before the answer that says it was made; a renamed one keeps its
    await app_ports_here(app, renamed);
    for (const service of fresh) {
        await service_probe(app, service);
    }
    const held = services_held(app);
    for (const service of fresh) {
        if ((service.policy.start !== 'always') || (service_phase(service) === 'running')) {
            continue;
        }
        // Stopped by hand, or stopped before its definition changed: it waits for Start
        if (held.has(service.name) || (was.has(service.name) && (up.has(service.name) === false))) {
            continue;
        }
        if (service_waits_for_remote(app, service)) {
            // It starts when its remote dials in, not before
            continue;
        }
        const promise = service_ensure_running(app, service);
        promise.catch(function () {
            // instance_start wrote why it failed; this catch only keeps the rejection quiet
        });
    }
    // A docker folder running as its databases change is started again now, its start writing
    // them into its env and compose.override.yaml first; an asleep one finds them at its next
    // start
    for (const service of repicked.filter(v => service_phase(v) === 'running')) {
        folder_start_again(app, service).catch(function () {
            // instance_start wrote why it failed; this catch only keeps the rejection quiet
        });
    }
    return out;
}

// A service given other remotes: a copy of it on one it may run on no more is stopped there,
// before the new definition starts anywhere. Nothing asks that remote for it again: left alone,
// it ran on for good, beside the one started where the config says now. A remote that is gone
// from the config by its name is not asked: a renamed one is the same remote, and its copies are
// found again when its agent dials in under the new name. One that is away cannot be asked: what
// runs there goes on (docs/orphans.md), and the note says so.
async function copies_left_stop(app, config, service, note)
{
    if (service_never_started(service)) {
        return;
    }
    const next = config.services.find(v => v.name === service.name);
    const allowed = remote_candidates(app, next).map(v => v.name);
    for (const instance of service.state.instances) {
        const name = instance.remote;
        if ((name === null) || (instance.phase === 'stopped') || allowed.includes(name) || (config.remotes.some(v => v.name === name) === false)) {
            continue;
        }
        try {
            await instance_stop(app, service, instance, `moved to ${next.remotes.join(', ')}`);
            note(`${service.name}: stopped on ${name}`);
        }
        catch (error) {
            note(`${service.name}: still running on ${name}: ${error.message}`);
        }
    }
}

// What could not be stopped or cleaned up where it runs, its remote away or its docker not
// answering, stays there as it is (docs/orphans.md), and the note says so. Thrown, it would keep
// the service here, and stop every save after this one at the same place.
function left_said(error)
{
    return `still running: ${error.message}`;
}

// Stopped and started again as a pull of its images does it, so its address is found again
// where the container made again publishes it
async function folder_start_again(app, service)
{
    await service_stop(app, service, 'databases changed');
    await service_ensure_running(app, service);
}

// A remote that is untouched keeps the link its agent already dialled in on; a token or a
// name that changed drops the link, and the agent dials in again with what the config now says.
// Answers with the names of the remotes that were made anew.
function remotes_apply(app, config, note)
{
    const next = [];
    const out = [];
    const removed = [];
    for (const item of config.remotes) {
        const old = app.remote_by_name[item.name];
        const old_item = app.config.remotes.find(v => v.name === item.name);
        if ((old !== undefined) && (JSON.stringify(old_item) === JSON.stringify(item))) {
            next.push(old);
            continue;
        }
        // Whether its logs go to Logline is told to the agent over the link it is on, and the
        // names its door answers, its title and its tags are read on this end; nothing about
        // the remote changed, so it does not have to dial in again
        if ((old !== undefined) && (JSON.stringify(Object.assign({}, old_item, LINK_KEPT)) === JSON.stringify(Object.assign({}, item, LINK_KEPT)))) {
            if (old_item.title !== item.title) {
                note(`remote ${item.name}: title changed`);
            }
            if (JSON.stringify(old_item.tags) !== JSON.stringify(item.tags)) {
                note(`remote ${item.name}: tags changed`);
            }
            if (JSON.stringify([old_item.logs, old_item.log_dirs]) !== JSON.stringify([item.logs, item.log_dirs])) {
                note(`remote ${item.name}: logs ${item.logs}${(item.log_dirs.length === 0) ? '' : `, ${item.log_dirs.length} ${(item.log_dirs.length === 1) ? 'folder' : 'folders'}`}`);
            }
            if (JSON.stringify(old_item.inbound) !== JSON.stringify(item.inbound)) {
                note(`remote ${item.name}: domains changed`);
            }
            old.title = item.title;
            old.tags = item.tags;
            old.logs = item.logs;
            old.log_dirs = item.log_dirs;
            old.inbound = item.inbound;
            next.push(old);
            continue;
        }

        // One just named waits for its agent; a remote renamed has had one (remote_rename_ties)
        if ((old === undefined) && (remote_linked_known(app, item.name) === undefined)) {
            remote_linked_known(app, item.name, 'never');
        }
        next.push(Object.assign({}, item, {state: remote_state(remote_linked_known(app, item.name))}));
        note((old === undefined) ? `remote ${item.name}: new, not connected yet` : `remote ${item.name}: definition changed, agent reconnecting`);
        link_drop(app, old, 'the definition changed');
        out.push(item.name);
    }
    for (const remote of app.remotes) {
        if (next.includes(remote)) {
            continue;
        }
        link_drop(app, remote, 'taken out of the config');
        if (config.remotes.some(v => v.name === remote.name) === false) {
            note(`remote ${remote.name}: removed`);
            remote_linked_known(app, remote.name, null);
            removed.push(remote.name);
        }
    }
    app.remotes = next;
    app.remote_by_name = Object.create(null);
    for (const remote of next) {
        app.remote_by_name[remote.name] = remote;
    }
    // A remote that is gone from the config must not go on writing to the log
    for (const name of removed) {
        logline_revoke(app, name).catch(function (error) {
            log_event(app, 'logline_revoke_error', {remote: name, reason: error.message});
        });
    }
    return out;
}

// The agent is told before the link goes, so it hangs up and dials again at once rather than
// finding out when whatever stands between the two lets the drop through — through a proxy
// that can be minutes. The drop itself follows once the word has had time to leave.
function link_drop(app, remote, reason)
{
    if ((remote === undefined) || (remote.state.socket === null)) {
        return;
    }
    const socket = remote.state.socket;
    log_event(app, 'remote_dropped', {remote: remote.name, reason, then: 'its agent dials in again'});
    try {
        link_send_message(socket, {type: 'bye', reason});
    }
    catch {
        // The link is already going; the destroy below is what matters
    }
    setTimeout(function () {
        socket.destroy();
    }, BYE_MS);
}

module.exports = app_apply_config;
