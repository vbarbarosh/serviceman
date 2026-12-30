const board_rules = require('./board_rules');
const crypto = require('crypto');
const databases_read = require('./databases_read');
const docker_container_name = require('./docker_container_name');
const door_peer_known = require('./door_peer_known');
const door_token = require('./door_token');
const door_wake_terms = require('./door_wake_terms');
const forward_dial = require('./forward_dial');
const program_spec_hash = require('./program_spec_hash');
const remote_candidates = require('./remote_candidates');
const service_compose_folder = require('./service_compose_folder');
const service_with_env_kept = require('./service_with_env_kept');
const services_held = require('./services_held');
const stream_peer = require('./stream_peer');

// What one machine's door routes by, written here and kept on that machine, so it goes on
// routing when serviceman is away:
//
// - names: the names its door answers, each with the service behind it, the wall in front of
//   it (the service's own, or the rule's) and whether it is on; and, for an app that picked a
//   store for each user on a CouchDB of this machine, that CouchDB (couch_of);
// - services: where each of those runs, and where each service of this machine runs that
//   another machine's door names — so its agent can answer its peers; of one on this machine, what
//   has to be here for the door to wake it by itself (door_wake_terms);
// - peers: how to reach the other machines' agents, and the token each asks with;
// - token: the one its own peers ask it with;
// - streams: the forwards and the mounts its peers may open on it, straight, and where each
//   leads, {forwards: {label: dial}, mounts: {label: {path, mode}}}; only on a machine one
//   such is from;
// - local: where a board published on it is answered, {ports}, on 127.0.0.1 and nowhere else;
//   only on a machine a board is on.
//
// The version is the table's own fingerprint: the machine says which one it serves, and it is
// sent again only when that differs.
function doors_table(app, remote)
{
    const names = {};
    const wanted = new Set();
    const own = board_rules.with_inbound(app, remote);
    const servers = databases_read(app).servers;
    for (const host of Object.keys(own)) {
        const rule = rule_of(app, own[host]);
        const couch = couch_of(servers, remote, app.service_by_name[rule.service], rule);
        if (couch !== null) {
            rule.couch = couch;
        }
        names[host] = rule;
        wanted.add(rule.service);
        if (rule.wall !== null) {
            wanted.add(rule.wall);
        }
    }
    // Services of this machine that another machine's door reaches: its peers ask for them
    let asked = false;
    for (const other of app.remotes) {
        if (other === remote) {
            continue;
        }
        const theirs = board_rules.with_inbound(app, other);
        for (const host of Object.keys(theirs)) {
            const rule = rule_of(app, theirs[host]);
            for (const name of [rule.service, rule.wall]) {
                const service = (name === null) ? undefined : app.service_by_name[name];
                if ((service !== undefined) && (place_of(app, remote, service).machine === remote.name)) {
                    wanted.add(name);
                    asked = true;
                }
            }
        }
    }
    const services = {};
    for (const name of Array.from(wanted).sort()) {
        const service = app.service_by_name[name];
        if (service !== undefined) {
            services[name] = place_of(app, remote, service);
        }
    }
    // Only the peers this machine's door reaches a service on, and a token only where one is
    // asked with: a machine nobody reaches has none
    const peers = {};
    for (const other of app.remotes) {
        // What it said at its hello, or — away since serviceman started — what it said before
        const peer = (other === remote) ? null : (other.state.doors_peer || door_peer_known(app, other.name));
        const used = Object.values(services).some(v => v.machine === other.name);
        if (used && (peer !== null) && (peer !== undefined)) {
            peers[other.name] = {addresses: peer.addresses, port: peer.port, token: door_token(app, other.name)};
        }
    }
    const streams = streams_of(app, remote);
    const table = {self: remote.name, token: (asked || (streams !== null)) ? door_token(app, remote.name) : null, names, services, peers};
    if (streams !== null) {
        table.streams = streams;
    }
    // A board published here: the ports its agent answers its names on, on 127.0.0.1 alone
    const local = board_rules(app, remote.name).ports;
    if (local.length > 0) {
        table.local = {ports: local};
    }
    const version = crypto.createHash('sha256').update(JSON.stringify(table)).digest('hex').slice(0, 12);
    return Object.assign({version}, table);
}

// The forwards whose service is on this machine and the mounts of its folders, each shown up on
// another machine whose agent comes here for it straight (stream_peer): what it may be asked to
// open, by name, and nothing else. null for none.
function streams_of(app, remote)
{
    const forwards = {};
    for (const item of app.config.forwards) {
        if ((item.off === false) && (item.to.here === false) && (item.from.remote === remote.name) && (item.to.remote !== remote.name) && (stream_peer(app, app.remote_by_name[item.to.remote], remote.name) !== null)) {
            forwards[item.label] = forward_dial(item.from);
        }
    }
    const mounts = {};
    for (const item of app.config.mounts) {
        if ((item.off === false) && (item.from.here === false) && (item.from.remote === remote.name) && (item.to.remote !== remote.name) && (stream_peer(app, app.remote_by_name[item.to.remote], remote.name) !== null)) {
            mounts[item.label] = {path: item.from.path, mode: item.mode};
        }
    }
    if ((Object.keys(forwards).length === 0) && (Object.keys(mounts).length === 0)) {
        return null;
    }
    return {forwards, mounts};
}

// The store for each user a name's app picked, as this machine's agent answers it at /_couch:
// {port, secret, admin}, the CouchDB's port on 127.0.0.1 here, the secret it trusts a signed name
// by and its admin, who makes each user's database. Only for a CouchDB that is up on this very
// machine, and a name with a wall to say who the user is; null otherwise, and /_couch goes to
// the app as any other path.
function couch_of(servers, remote, service, rule)
{
    if ((service === undefined) || (service.store === null) || (service.store === undefined) || (rule.wall === null)) {
        return null;
    }
    const server = servers.find(v => v.name === service.store.server);
    if ((server === undefined) || (server.engine !== 'couchdb') || (server.remote !== remote.name) || (server.phase !== 'up') || (server.users.admin === undefined)) {
        return null;
    }
    return {port: server.port, secret: server.secret, admin: server.users.admin};
}

// A rule as the config holds it — a service's name alone, or {service, off, auth} — in the one
// shape the door reads. The wall is the one its service stands behind wherever it is asked, or
// else the rule's own (wall_route); a rule of "*" is handed to serviceman, which asks the wall
// of the app it finds.
function rule_of(app, rule)
{
    const service = (typeof rule === 'string') ? rule : rule.service;
    const named = app.service_by_name[service];
    const own = ((named === undefined) || (named.auth === null) || (named.auth === undefined)) ? null : named.auth;
    if (typeof rule === 'string') {
        return {service, wall: own, off: false};
    }
    const said = ((rule.auth === undefined) || (rule.auth === null) || (rule.auth === '')) ? null : rule.auth;
    return {service, wall: (own === null) ? said : own, off: (rule.off === true)};
}

// Where a service runs and how its machine reaches it: the machine a running copy is on, or the
// first it may run on; a container by its name and the port inside, a program by its port, an
// address serviceman does not start by the address. A service with no machine — one this host
// answers itself — is null there, and a door hands its requests to serviceman.
function place_of(app, remote, service)
{
    const running = service.state.instances.find(v => (v.remote !== null) && (v.remote !== undefined));
    const candidates = remote_candidates(app, service);
    const machine = (running !== undefined) ? running.remote : ((candidates.length === 0) ? null : candidates[0].name);
    if (service.type === 'files') {
        // serviceman serves it itself: the door hands its requests over
        return {service: service.name, machine: null, kind: 'files'};
    }

    // Its folder is being worked on, a new version put in it or the whole of it copied to another
    // machine (service_hold): a door that woke it would run it in what is half there. serviceman
    // keeps its visitors waiting until the work is over
    if ((service.state.hold_promise !== null) && (service.state.hold_promise !== undefined)) {
        return {service: service.name, machine: null, kind: 'held'};
    }

    // Always up, and stopped by hand: it is off until its Start, which a door would not know of.
    // serviceman says so to its visitors (is_held_off)
    if (services_held(app).has(service.name) && (service.policy.start === 'always')) {
        return {service: service.name, machine: null, kind: 'off'};
    }

    // An app on a socket file is reached through serviceman, which carries its requests into the
    // file over the link, as a forward carries a connection: the door hands them over
    if ((service.type === 'external') && (service.upstream.socket !== undefined)) {
        return {service: service.name, machine: null, kind: 'external'};
    }
    if (service.type === 'external') {
        const upstream = service.upstream;
        return {service: service.name, machine, kind: 'external', upstream: (typeof upstream === 'string') ? upstream : `${upstream.host}:${upstream.port}`};
    }
    // A folder is woken the way serviceman starts it, by compose in it, and found by its port
    if (service_compose_folder(service) !== null) {
        return {service: service.name, machine, kind: 'compose', cwd: service.cwd, port: service.port};
    }
    if ((service.type === 'docker') || ((service.type === 'shell') && (service.image !== undefined) && (service.image !== null))) {
        return Object.assign({service: service.name, machine, kind: 'docker', container: docker_container_name(service, 1), port: service.port}, (machine === remote.name) ? door_wake_terms(app, remote, service) : {});
    }
    // A program by its port, and by what it is started with: a door that finds it asleep starts
    // it again from the start its machine kept, while that start is of this definition
    return Object.assign({service: service.name, machine, kind: 'program', port: service.port, spec: program_spec_hash(service_with_env_kept(app, null, service))}, (machine === remote.name) ? door_wake_terms(app, remote, service) : {});
}

module.exports = doors_table;
