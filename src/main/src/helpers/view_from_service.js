const docker_container_name = require('./docker_container_name');
const listens_said = require('./listens_said');
const service_app_folder = require('./service_app_folder');
const service_inflight = require('./service_inflight');
const service_phase = require('./service_phase');
const service_redir = require('../service_redir');
const service_version_folder = require('./service_version_folder');
const upstream_said = require('./upstream_said');

// How much of what a service said goes into every status answer. The whole of it is 60 lines
// and the page asks once a second; this is the tail that says what is happening now.
const SAID_LINES = 12;

// The picture of one service the control page and the waiting page read. `seen` is what the last
// look heard (health_seen_now), for its copies' answers; left out, each is null
function view_from_service(service, now, seen)
{
    const state = service.state;
    const at = (now === undefined) ? Date.now() : now;
    const phase = service_phase(service);
    const storage = [];
    for (const volume of ((service.volumes === undefined) ? [] : service.volumes)) {
        storage.push({kind: volume.kind, source: volume.source, target: volume.target, readonly: volume.readonly});
    }
    const instances = [];
    for (const instance of state.instances) {
        instances.push(view_from_instance(service, instance, at, seen));
    }
    const running = instances.filter(v => v.phase === 'running');
    const out = {
        name: service.name,
        title: service.title,
        type: service.type,
        source: source_from_service(service),
        remotes: service.remotes,
        publish: {
            hosts: service.hosts,
            port: (service.port === undefined) ? null : service.port,
            strip_prefix: service.strip_prefix,
        },
        phase,
        // The wall it stands behind wherever it is asked, or null
        auth: (service.auth === undefined) ? null : service.auth,
        // 'apps' where that wall is the one in front of every app (apps.auth), null where it is its own
        auth_from: (service.auth_from === 'apps') ? 'apps' : null,
        redirect: (service.redirect === undefined) ? null : service.redirect,
        // The address serviceman keeps for it on its own hostname, for the rules that only
        // accept `localhost` — an OAuth callback above all
        redir: (service.hosts.length === 0) ? null : service_redir(service),
        // Whether there is anything to fetch again: a program that puts itself in place
        installs: (service.type === 'shell') && (service.lifecycle.install !== null),
        // Whether that empties its folder first: one serviceman made for its install line, with no
        // update line to bring it up to date in place
        fetch_empties: (service.type === 'shell') && (service.cwd_made === true) && (service.lifecycle.update === null),
        // The folder of an app folder, which takes a new version with its data/ kept; null for
        // anything else
        app_folder: service_app_folder(service),
        // The folder a new version goes to, data/ kept: an app folder's, or a docker service's
        // kept as a folder; null for anything else
        version_folder: service_version_folder(service),
        // The repository on GitHub an app of files is taken from, by its address; null for any other
        github: (service.github === undefined) ? null : service.github,
        // The socket file an app listens on, where serviceman passes its requests; null for any other
        socket: ((service.type === 'external') && (service.upstream.socket !== undefined)) ? service.upstream.socket : null,
        // ...and as every card says it: data/sockets/va.sock for one of serviceman's own side
        socket_said: ((service.type === 'external') && (service.upstream.socket !== undefined)) ? upstream_said(service.upstream) : null,
        // Where a program runs on its machine, as the config says it: a path under the agent's
        // services folder when it is not absolute, that folder itself when null. The page opens
        // its Files and its Shell there. null for anything but a program.
        folder: (service.type === 'shell') ? service.cwd : null,
        // Whether there is an image behind it, and so something a pull could bring
        image: (service.type === 'docker') ? service.image : null,
        // The databases it picked in its Data tab, [{server, database, env}]: names alone, never
        // a password
        databases: (service.databases === undefined) ? [] : service.databases,
        // The folders it picked there, [{path, env}], path null for the one kept for it
        folders: (service.folders === undefined) ? [] : service.folders,
        // The store for each user it picked there, {server}, a CouchDB at /_couch; null for none
        store: (service.store === undefined) ? null : service.store,
        // Where it runs, which is how it reaches a database: in a container (a docker image, a
        // program in an image) or on the machine itself; null for what serviceman does not start
        runs_in: runs_in_of(service),
        // Work that the phase does not show, and the last of what it printed while doing it,
        // so that a page open on a slow install sees the install rather than a still picture
        doing: (state.doing === undefined) ? null : state.doing,
        progress: (state.progress === undefined) ? null : state.progress,
        progress_text: (state.progress_text === undefined) ? null : state.progress_text,
        copy: copy_view((state.copy === undefined) ? null : state.copy, at),
        said: state.said.slice(-SAID_LINES),
        upstream: (running.length > 0) ? running[0].upstream : null,
        started_at: oldest_started_at(state.instances),
        stopped_at: state.stopped_at,
        uptime_ms: null,
        idle_ms: newest_idle_ms(state.instances, at),
        stop_in_ms: null,
        instances,
        instances_running: running.length,
        queue: state.queue.length,
        storage,
        cold_start_ms: state.cold_start_ms,
        requests: state.requests,
        inflight: service_inflight(service),
        error: state.last_error,
        failures: state.failures,
        gave_up: state.gave_up_at !== null,
        policy: {
            start: service.policy.start,
            stop_after_idle_ms: service.policy.stop_after_idle_ms,
            start_timeout_ms: service.policy.start_timeout_ms,
            stop_timeout_ms: service.policy.stop_timeout_ms,
            request_timeout_ms: service.policy.request_timeout_ms,
            scale_down_after_ms: service.policy.scale_down_after_ms,
            instances: service.policy.instances,
            concurrency: service.policy.concurrency,
            restart: service.policy.restart,
            warmup: {queue: service.policy.warmup.queue, wait_ms: service.policy.warmup.wait_ms},
            autoscale: service.policy.autoscale,
        },
    };
    if (out.started_at !== null) {
        out.uptime_ms = at - out.started_at;
    }
    if ((phase === 'running') && (out.idle_ms !== null) && (service.policy.stop_after_idle_ms !== null) && (service.policy.start !== 'always')) {
        out.stop_in_ms = Math.max(0, service.policy.stop_after_idle_ms - out.idle_ms);
    }
    return out;
}

// What the service is made of, said in the words of its kind — the image, the command, the
// folder — so the page can show where what runs came from
function source_from_service(service)
{
    if ((service.type === 'docker') && (service.cwd !== null)) {
        return {label: 'Folder', text: service.cwd};
    }
    if (service.type === 'docker') {
        return {label: 'Image', text: service.image};
    }
    if (service.type === 'shell') {
        const line = ((service.command === undefined) || (service.command === null)) ? service.argv.join(' ') : service.command;
        return {label: 'Command', text: (service.cwd === null) ? line : `${line} in ${service.cwd}`};
    }
    // kept: the folder is apps/<name> of serviceman's own state folder, where an app sent to it goes
    if (service.type === 'files') {
        return {label: 'Files', text: (service.folder === null) ? `apps/${service.name}` : service.folder, kept: (service.folder === null)};
    }
    return {label: (service.upstream.socket === undefined) ? 'Answers at' : 'Its socket', text: upstream_said(service.upstream)};
}

function view_from_instance(service, instance, at, seen)
{
    const answer = (seen === undefined) ? undefined : seen.items.get(`service:${service.name}:${instance.slot}`);
    return {
        slot: instance.slot,
        // The container a docker service runs in, by the name serviceman gives it: the page
        // finds its files through it
        container: (service.type === 'docker') ? docker_container_name(service, instance.slot) : null,
        phase: instance.phase,
        remote: instance.remote,
        upstream: (instance.upstream === null) ? null : upstream_said(instance.upstream),
        uptime_ms: (instance.started_at === null) ? null : at - instance.started_at,
        idle_ms: (instance.last_activity_at === null) ? null : at - instance.last_activity_at,
        inflight: instance.inflight,
        requests: instance.requests,
        error: instance.last_error,
        // Whether it answered at the last look, {state, text, detail} as Health has it: bad for no
        // answer; null for one nobody has asked yet
        answer: (answer === undefined) ? null : answer,
        // How it stands, for the page's note: how long its start has run so far, how long its
        // last run lasted and how it ended, its restarts in a row since when, and the next try
        starting_ms: ((instance.phase === 'starting') && (instance.began_at !== null)) ? (at - instance.began_at) : null,
        ran_ms: instance.ran_ms,
        exit: instance.exit,
        stopped_at: instance.stopped_at,
        restarts: instance.restarts,
        restarts_since: instance.restarts_since,
        next_try_ms: (instance.restart_at === null) ? null : Math.max(0, instance.restart_at - at),
        // Where it does listen, on its way up or failed with nothing answering where it was told
        // to: {text, ports}, the ports being those a press of the page's can write; null for
        // nothing to say
        listens: listens_said(service, instance.listens),
    };
}

// Since when the service has been up, which is the oldest copy of it that is up now. One that
// is stopped or failed has no say in it: `Up for` is about being up.
function oldest_started_at(instances)
{
    let out = null;
    for (const instance of instances) {
        if ((instance.started_at === null) || ((instance.phase !== 'running') && (instance.phase !== 'lost'))) {
            continue;
        }
        if ((out === null) || (instance.started_at < out)) {
            out = instance.started_at;
        }
    }
    return out;
}

function newest_idle_ms(instances, at)
{
    let out = null;
    for (const instance of instances) {
        if ((instance.phase !== 'running') || (instance.last_activity_at === null)) {
            continue;
        }
        const idle = at - instance.last_activity_at;
        if ((out === null) || (idle < out)) {
            out = idle;
        }
    }
    return out;
}

// A copy as the page's panel takes it (copy_progress), with the time left worked out here, on
// this host's clock: by bytes when they are all known, else by how far it is
function copy_view(copy, at)
{
    if (copy === null) {
        return null;
    }
    const ms = at - copy.began_ms;
    const ratio = ((copy.ratio !== null) && (copy.ratio !== undefined)) ? copy.ratio : (((copy.bytes === null) || (copy.bytes === 0)) ? null : copy.bytes_done/copy.bytes);
    const left_ms = ((ratio === null) || (ratio <= 0.01) || (ms < 2000)) ? null : ms*(1 - ratio)/ratio;
    return {title: copy.title, unit: copy.unit, state: 'going', files: copy.files, files_done: copy.files_done, failed: 0, bytes: copy.bytes, bytes_done: copy.bytes_done, ratio: (copy.ratio === undefined) ? null : copy.ratio, samples: copy.samples, left_ms, now: copy.now};
}

// container, machine, or null for a service serviceman does not start
function runs_in_of(service)
{
    if (service.type === 'docker') {
        return 'container';
    }
    if (service.type === 'shell') {
        return (service.image === null) ? 'machine' : 'container';
    }
    return null;
}

module.exports = view_from_service;
