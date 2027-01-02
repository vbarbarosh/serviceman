const app_routes_rebuild = require('./app_routes_rebuild');
const crypto = require('crypto');
const doors_from_env = require('./doors_from_env');
const externals_attach = require('./externals_attach');
const load_test_runs_read = require('./load_test_runs_read');
const own_container_id = require('./own_container_id');
const remote_linked_known = require('./remote_linked_known');
const remote_state = require('./remote_state');
const state_dir_from_env = require('./state_dir_from_env');
const state_from_service = require('./state_from_service');

// The running picture of the config: every service gets a state object the handlers mutate.
// The tables by name are looked up with names a request brings, so they have no prototype: a
// service or a remote called `constructor` is one that is not there, not Object's own.
function app_from_config(config)
{
    const out = {
        config,
        services: [],
        service_by_name: Object.create(null),
        remotes: [],
        remote_by_name: Object.create(null),
        routes_exact: Object.create(null),
        routes_wildcard: [],
        log_lines: [],
        // The group every other group hangs off; main.js makes it when the process starts
        log_group: null,
        // Whether stdout carries the time; a runtime that stamps its own lines does not need it
        log_stdout_time: true,
        // Where serviceman writes down what it is running, for the next serviceman to read
        state_dir: state_dir_from_env(process.env, config.base_dir),
        // The doors this host answers on, once they are open. A request that comes in through
        // a remote's link is handed to the services one.
        servers: null,
        // Which way in is this computer and which the tailnet, where serviceman cannot tell by
        // itself: in its image (doors_from_env, localhost_name_allowed)
        doors: doors_from_env(process.env),
        // The keys of the load tests running now, each of its run: their requests bring it to
        // be answered at a .localhost name from their remote (localhost_name_allowed)
        load_test_keys: new Set(),
        // What signs a grant to open a remote's files under their own address (fs_grant_make):
        // made here, kept nowhere, so a grant ends with the process that gave it
        fs_grant_key: crypto.randomBytes(32),
        // One change to the config file at a time, whoever is writing it
        config_lock: Promise.resolve(),
        // The apps a zip of files is being put in place for now: one at a time each. One being
        // renamed is here too, under both its names, and in apps_renaming (app_folder_rename)
        files_sending: new Set(),
        apps_renaming: new Set(),
        // The apps being made on a remote now, by name, until the config has them: what their
        // steps print there is kept with them (app_folder_put, service_said)
        apps_making: Object.create(null),
        // The database servers being brought up now, by name, and each one's databases as it
        // said them last, {at, rows} (handle_databases)
        database_jobs: new Set(),
        database_lists: new Map(),
        // What each server's public port's remote firewall said last, by its name
        // (database_public_firewall)
        database_firewall: new Map(),
        // The connections agents' tokens hold open now (control_token_live)
        control_token_live: new Set(),
        // What is held of the history of each token's uses, by its id (token_uses_of)
        token_uses: new Map(),
        // Remotes taken out of the config while they were away. A laptop that was asleep when
        // it was removed dials in with a token nothing holds any more, and it is owed the
        // reason: it was taken away, so it can stop and take itself off that remote.
        removed: [],
        started_at: Date.now(),
        // What is wrong now, by key, as the last check found it (problems_check), and the check
        // in progress: a second one asked meanwhile waits for it instead
        problems: new Map(),
        problems_check: null,
        // How far serviceman's own log was read for each Logs tab that shows it (service_visits)
        visit_looks: new Map(),
        // What the log said of when the services ran, by the name of each day's file, and the
        // reading of it under way, which the next one waits for (uptime_events_read)
        uptime_days: new Map(),
        uptime_reading: Promise.resolve(),
        // Whether Logline's table has TimestampTime, as far as ClickHouse said (service_lines)
        logline_by_second: true,
        // What the last check asked and heard, the good with the bad, by key (health_from_views)
        health_seen: {checked_at: null, items: new Map()},
        // The Security page's last look at each remote, by name, the looks going on now
        // (security_check), and the mend a click started on each (POST /api/v1/security/mend)
        security: {seen: new Map(), running: new Map(), mending: new Map()},
        // Where the service door ended up, once it is open
        listen_port: null,
        // What went through each forward, by label: since this serviceman started, and the
        // totals of the last one added. A label is any line of text, `constructor` too: the
        // tables by label have no prototype for it to find
        forward_counts: Object.create(null),
        // What went through each mount, by label (mount_join)
        mount_counts: Object.create(null),
        // What forward_totals_write last put on disk, so an unchanged one is not written again
        forward_totals_text: null,
        // The forwards serviceman itself listens for, by label, and one change to them at a time
        // (forwards_here)
        forwards_here: Object.create(null),
        forwards_here_lock: Promise.resolve(),
        // Each app's own port, by app, and one change to them at a time (app_ports_here)
        app_ports_here: Object.create(null),
        app_ports_lock: Promise.resolve(),
        // The tailnet's certificate those ports answer https with, once tailscale gave one
        // (tailnet_cert_read): context null while there is none
        tailnet_cert: {domain: null, context: null, until: null, at: 0, off: false, error: null, busy: false},
        // What this computer's DNS last said of each address's name, for Addresses: {at, said}
        address_lookups: new Map(),
        // The last upgrade of several remotes at once, from the Remotes list (apt_all_run), and
        // the container this serviceman runs in: the remote that runs it goes last
        apt_all: null,
        own_container: own_container_id(),
    };
    for (const item of config.services) {
        out.services.push(Object.assign({}, item, {state: state_from_service(item)}));
    }
    for (const item of config.remotes) {
        const remote = Object.assign({}, item, {state: remote_state(remote_linked_known(out, item.name))});
        out.remotes.push(remote);
        out.remote_by_name[remote.name] = remote;
    }
    // The load tests run so far, the last few of each
    out.load_test_runs = load_test_runs_read(out);
    externals_attach(out, out.services);
    app_routes_rebuild(out);
    return out;
}

module.exports = app_from_config;
