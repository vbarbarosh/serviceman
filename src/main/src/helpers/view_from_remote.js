const agent_status_command = require('./agent_status_command');
const logline_viewer_of = require('./logline_viewer_of');
const remote_tags = require('./remote_tags');
const remote_unanswered = require('./remote_unanswered');

const RE_DNS_NAME = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*$/;
const RE_IP = /^[0-9a-f:.]+$/i;

// The picture of one remote the control page reads. `logline` is the config's, null when this
// host sends nobody's lines anywhere.
function view_from_remote(remote, now, logline)
{
    const state = remote.state;
    const at = (now === undefined) ? Date.now() : now;
    return {
        name: remote.name,
        title: remote.title,
        tags: remote_tags(remote),
        // Which of them the machine said about itself, and which the config gives it
        tags_declared: state.declared,
        phase: state.phase,
        address: state.address,
        agent_version: state.agent_version,
        agent_built: (state.agent_built === undefined) ? null : state.agent_built,
        update_refused: (state.update_refused === undefined) ? null : state.update_refused,
        // What shows there how its agent stands, for a person who looks why it is away
        agent_status_command: agent_status_command(state.resources),
        connected_at: state.connected_at,
        uptime_ms: ((state.phase === 'offline') || (state.connected_at === null)) ? null : at - state.connected_at,
        left_at: state.left_at,
        // False for a machine only named so far: its agent has not dialled in yet
        linked_once: state.linked_once,
        latency_ms: state.latency_ms,
        throughput_bps: state.throughput_bps,
        // A call it answers in a blink, waiting for its answer longer than it should: {method,
        // ms, heard_ms}, or null while it answers
        unanswered: remote_unanswered(state, at),
        // The names this machine's door may serve, and how much is riding its link right now
        inbound: (remote.inbound === undefined) ? [] : remote.inbound,
        streams: Object.keys(state.streams).length,
        machine: machine_of(state),
        error: state.last_error,
        // Where its lines go: whether they are meant to, where to, from when, and why not
        // Whether its door routes by a table of its own, and whether it holds the one written
        // for it now; null from an agent too old to route
        doors: ((state.resources === null) || (state.resources === undefined) || (state.resources.doors === undefined)) ? null : {
            told: (state.doors_told === undefined) ? null : state.doors_told,
            wanted: (state.doors_wanted === undefined) ? null : state.doors_wanted,
            peer: (state.doors_peer === undefined) ? null : state.doors_peer,
            error: (state.doors_error === undefined) ? null : state.doors_error,
        },
        logline: {
            logs: (remote.logs === undefined) ? 'off' : remote.logs,
            dirs: (remote.log_dirs === undefined) ? [] : remote.log_dirs,
            endpoint: ((logline === undefined) || (logline === null)) ? null : logline.endpoint,
            // Where Logline's viewer is as the config says, null when it does not; and where the
            // page opens it, the control page's own then (logline_viewer_of)
            ui: ((logline === undefined) || (logline === null)) ? null : logline.ui,
            viewer: logline_viewer_of(logline),
            told: (state.logline_told !== null) && (state.logline_told !== undefined),
            floor: (state.logline_floor === undefined) ? null : state.logline_floor,
            error: (state.logline_error === undefined) ? null : state.logline_error,
            // The addresses its token works from, and when Logline issued it
            ips: (state.logline_ips === undefined) ? null : state.logline_ips,
            issued_at: (state.logline_issued_at === undefined) ? null : state.logline_issued_at,
            // What the machine says about its sending; null from an agent that does not say
            status: ((state.stats === null) || (state.stats === undefined) || (state.stats.logline === undefined)) ? null : state.stats.logline,
        },
    };
}

// The machine as one object: what it is (the hello) and what moves (the heartbeat), merged
// here so every reader sees one fresh picture. The wire keeps its two halves; nothing
// downstream has to know. A machine that never dialled in is null; a value its agent is too
// old to say is null too.
function machine_of(state)
{
    const resources = state.resources;
    if (resources === null) {
        return null;
    }
    const stats = state.stats;
    return {
        hostname: resources.hostname,
        user: (resources.user === undefined) ? null : resources.user,
        os: (resources.os === undefined) ? null : resources.os,
        platform: resources.platform,
        arch: resources.arch,
        node: resources.node,
        dir: (resources.dir === undefined) ? null : resources.dir,
        services: services_of(resources),
        docker: resources.docker,
        // Where its engine's API answers, null where the agent reaches none: a podman, until
        // somebody turns its socket on
        docker_socket: (resources.docker_socket === undefined) ? null : resources.docker_socket,
        // What of the machine a program in an image can be given there, {'/dev/kvm': 'open'}, or
        // 'closed', no key for what it has not; null from an agent that does not say, and gives none.
        // `gpu`, its video card, is 'none' where it has none, and no key from an agent from before it
        devices: (resources.devices === undefined) ? null : resources.devices,
        // The nodes of that card, and how each stands: {'/dev/dri/renderD128': 'open'}
        gpu_nodes: (resources.gpu_nodes === undefined) ? null : resources.gpu_nodes,
        // What an NVIDIA card there lacks to be open (nvidia_lacks): '' for nothing, null for no such card
        nvidia_lacks: (resources.nvidia_lacks === undefined) ? null : resources.nvidia_lacks,
        // null says the agent is from before the naming — not the same as an empty list
        can: Array.isArray(resources.can) ? resources.can : null,
        // The addresses others may see it at; null from an agent that does not say
        addresses: Array.isArray(resources.addresses) ? resources.addresses : null,
        // Its name and address on the tailnet, {name, ip}, each null where it is not known; null
        // off a tailnet, and from an agent before 1.37 that does not say
        tailnet: tailnet_of(resources.tailnet),
        cpu: resources.cpu,
        mem: {total: resources.mem.total, free: (stats === null) ? null : stats.mem_free},
        disk: {path: resources.disk.path, total: resources.disk.total, free: (stats === null) ? resources.disk.free : stats.disk_free},
        // Every disk together; null from an agent that does not count them yet
        disks: ((stats === null) || (stats.disks === undefined)) ? null : stats.disks,
        uptime_ms: (stats === null) ? null : stats.uptime_ms,
        load: (stats === null) ? null : stats.load,
        // null from an agent that does not measure it yet
        cpu_busy: ((stats === null) || (stats.cpu_busy === undefined)) ? null : stats.cpu_busy,
        // null too for a machine with no video card that says how busy it is
        gpu_busy: ((stats === null) || (stats.gpu_busy === undefined)) ? null : stats.gpu_busy,
        battery: ((stats === null) || (stats.battery === undefined)) ? null : stats.battery,
        temperature: ((stats === null) || (stats.temperature === undefined)) ? null : stats.temperature,
        // Where the numbers above come from: servermon running, off or silent. null from an
        // agent that measured them itself
        servermon: ((stats === null) || (stats.servermon === undefined)) ? null : stats.servermon,
        // The last 30 days, {known_ms, down_ms}: null from an agent before 1.22, or before
        // servermon's first line
        uptime_30d: ((stats === null) || (stats.uptime_30d === undefined)) ? null : stats.uptime_30d,
        updates: ((stats === null) || (stats.updates === undefined)) ? null : stats.updates,
        // A restart asked from the page: where it stands, and how it ended
        restart: (state.restart === null) ? null : Object.assign({}, state.restart),
        // The door on that machine: where it is and who may knock, as the file says right now.
        // null is no door — an agent from before them, or one whose link is not up.
        door: ((stats === null) || (stats.door === undefined)) ? null : stats.door,
    };
}

// What the agent said of the tailnet, kept to the shape the page reads: a name is a DNS name
// and an address an address, whatever else the hello carried
function tailnet_of(said)
{
    if ((said === null) || (typeof said !== 'object')) {
        return null;
    }
    const name = ((typeof said.name === 'string') && RE_DNS_NAME.test(said.name)) ? said.name : null;
    const ip = ((typeof said.ip === 'string') && RE_IP.test(said.ip)) ? said.ip : null;
    return ((name === null) && (ip === null)) ? null : {name, ip};
}

// The folder its agent installs into. An agent before 1.23 does not say, and installs into
// services/ under its own folder unless it was told another
function services_of(resources)
{
    if (typeof resources.services === 'string') {
        return resources.services;
    }
    if (typeof resources.dir === 'string') {
        return `${resources.dir.replace(/\/+$/, '')}/services`;
    }
    return null;
}

module.exports = view_from_remote;
