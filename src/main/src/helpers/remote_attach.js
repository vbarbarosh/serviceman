const apt_lane = require('./apt_lane');
const apt_said = require('./apt_said');
const database_ports_follow = require('./database_ports_follow');
const docker_lane = require('./docker_lane');
const docker_shell_said = require('./docker_shell_said');
const door_peer_known = require('./door_peer_known');
const doors_tell = require('./doors_tell');
const format_bytes = require('@vbarbarosh/node-helpers/src/format_bytes');
const format_duration_ms = require('../../../helpers/format_duration_ms');
const forwards_counts_apply = require('./forwards_counts_apply');
const forwards_tell = require('./forwards_tell');
const image_prepull_start = require('./image_prepull_start');
const k6_lane = require('./k6_lane');
const link_carrying = require('./link_carrying');
const link_read = require('../../../helpers/link_read');
const link_send_message = require('../../../helpers/link_send_message');
const load_test_said = require('./load_test_said');
const log_bind = require('./log_bind');
const log_event = require('./log_event');
const log_ids_valid = require('../../../helpers/log_ids_valid');
const log_line = require('./log_line');
const log_scope = require('./log_scope');
const logline_tell = require('./logline_tell');
const machine_restart = require('./machine_restart');
const mounts_counts_apply = require('./mounts_counts_apply');
const mounts_tell = require('./mounts_tell');
const program_ended = require('./program_ended');
const remote_call = require('./remote_call');
const remote_call_wait = require('./remote_call_wait');
const remote_devices_keep = require('./remote_devices_keep');
const remote_linked_known = require('./remote_linked_known');
const remote_measure = require('./remote_measure');
const remote_said_refusal = require('./remote_said_refusal');
const remote_services_lost = require('./remote_services_lost');
const remote_services_wake = require('./remote_services_wake');
const remote_tags = require('./remote_tags');
const remotes_update = require('./remotes_update');
const service_probe = require('./service_probe');
const service_said = require('./service_said');
const serviceman_here = require('./serviceman_here');
const shared_tell = require('./shared_tell');
const tags_declared = require('./tags_declared');
const tunnel_inbound = require('./tunnel_inbound');
const tunnel_read = require('./tunnel_read');

const HELLO_TIMEOUT_MS = 10000;
const KEEPALIVE_MS = 30000;

// How long after its last look a machine with no docker is asked again: one that booted says
// hello before its docker daemon answers. And one whose docker does not take its NVIDIA card: it may
// be told to by then
const DOCKER_AGAIN_MS = 60000;

// A key of a line is a word, as its sender is
const RE_KEY = /^[a-z_][a-z0-9_]*$/;

const TUNNEL_KINDS = ['d', 'e', 'x', 'r'];

// Joins a fresh link to its remote and reads what comes over it until it drops. The link says
// what it does in the group of the knock that opened it; nothing new is made for it.
function remote_attach(app, remote, socket, claimed)
{
    return link_join(app, remote, socket, (claimed === undefined) ? [] : claimed);
}

function link_join(app, remote, socket, claimed)
{
    const state = remote.state;
    state.declared = tags_declared(app, remote, claimed);
    socket.setNoDelay(true);
    socket.setKeepAlive(true, KEEPALIVE_MS);
    state.socket = socket;
    state.phase = 'greeting';
    state.address = socket.remoteAddress;
    state.connected_at = Date.now();
    state.linked_once = true;
    state.last_error = null;
    // A new link is a new story: the groups this machine told us about belong to the old one,
    // and so does what was said of the lines it sent that could not be kept
    state.groups = new Set();
    state.lines_refused = {};
    link_read(socket, log_bind(function (kind, body) {
        try {
            frame_read(app, remote, kind, body);
        }
        catch (error) {
            link_error(app, remote, {reason: error.message});
            socket.destroy();
        }
    }));
    socket.on('error', function (error) {
        state.last_error = error.message;
    });
    // The machine hung up. A socket taken over from an http upgrade stays half-open when that
    // happens — readable closed, writable still open — so without this the link would read as
    // online until a ping half a minute later said otherwise, and services would be sent to a
    // machine that is already gone.
    socket.on('end', function () {
        socket.destroy();
    });
    socket.on('close', log_bind(function () {
        link_gone(app, remote, socket);
    }));
    const timer = setTimeout(function () {
        if ((state.socket === socket) && (state.phase === 'greeting')) {
            link_error(app, remote, {reason: 'no_hello', within_ms: HELLO_TIMEOUT_MS});
            socket.destroy();
        }
    }, HELLO_TIMEOUT_MS);
    timer.unref();
}

function frame_read(app, remote, kind, body)
{
    // Anything arriving is the machine saying it is there — a beat, an answer, a line of
    // output. This is what the host reads instead of asking.
    remote.state.heard_at = Date.now();
    remote.state.quiet_said = false;
    if (kind === 'o') {
        // The one frame a machine opens a stream with: something knocked at its http socket
        stream_refused(app, remote, tunnel_inbound(app, remote, body));
        return;
    }
    if (TUNNEL_KINDS.includes(kind)) {
        stream_refused(app, remote, tunnel_read(remote, kind, body));
        return;
    }
    if (kind === 'b') {
        call_answer(app, remote, body.readUInt32BE(0), true, {bytes: body.length - 4});
        return;
    }
    if (kind !== 'm') {
        link_error(app, remote, {reason: 'unknown_frame', kind});
        return;
    }
    let message;
    try {
        message = JSON.parse(body.toString('utf8'));
    }
    catch (error) {
        link_error(app, remote, {reason: error.message});
        return;
    }
    message_read(app, remote, message);
}

function message_read(app, remote, message)
{
    const state = remote.state;
    if (message.type === 'beat') {
        // It says nothing but that it is there, which is the whole of what a beat is for. The
        // time it arrived was written down before this, with every other kind of frame. It is
        // answered in kind: the machine hangs up on a link that carries nothing from this end,
        // and a host that never speaks unasked is a host it would never hear.
        link_send_message(state.socket, {type: 'beat'});
        return;
    }
    if (message.type === 'bye') {
        // The machine is going and says why. There is nothing to wait out.
        state.leaving = String(message.reason || 'going');
        log_event(app, 'remote_leaving', {remote: remote.name, reason: state.leaving});
        return;
    }
    if (message.type === 'hello') {
        // Its hello is its own word, and the status reads what is kept of it for as long as
        // serviceman runs: one whose resources are of another shape is refused whole, and
        // nothing of it is kept. Its machine stays as it was before it: one that has said
        // nothing, or what it said last.
        const odd = remote_said_refusal('resources', message.resources);
        if (odd !== null) {
            link_error_once(app, remote, {reason: 'hello_shape', part: odd, then: 'refused, and its link closed'});
            state.socket.destroy();
            return;
        }
        state.phase = 'online';
        state.heard_at = Date.now();
        state.agent_version = message.agent;
        // Which build of the agent that machine is running, so a refresh can be seen to have
        // happened: the version alone changes far more rarely than the file does
        state.agent_built = (message.built === undefined) ? null : message.built;
        state.resources = message.resources;
        state.docker_looked_at = Date.now();
        remote_linked_known(app, remote.name, 'up');
        log_event(app, 'remote_online', Object.assign({remote: remote.name, from: state.address, agent: message.agent, tags: remote_tags(remote)}, machine_words(message.resources)));
        stats_keep(app, remote, message.stats);
        machine_restart.online(app, remote, message.stats);
        remotes_update(app);
        measure_now(app, remote);
        serviceman_here.ask(app, remote);
        services_wake(app, remote);
        image_prepull_start(app, remote);
        // What it already knows about Logline, as it says; it is told only what differs
        const said = message.resources.logline;
        state.logline_told = ((said === undefined) || (said === null)) ? null : logline_tell.mark(said.logs, said.endpoint, said.token_sha, Array.isArray(said.dirs) ? said.dirs : []);
        state.logline_floor = ((said === undefined) || (said === null)) ? null : said.floor;
        logline_tell(app, remote);
        // The door table it serves, and where its peers reach it — which is every other
        // machine's table changing, so each is told what differs
        const doors = message.resources.doors;
        state.doors_told = ((doors === undefined) || (doors === null)) ? null : doors.version;
        state.doors_peer = ((doors === undefined) || (doors === null) || (doors.peer === null)) ? state.doors_peer : door_peer_known(app, remote.name, doors.peer);
        doors_tell(app);
        // A new link is told its forwards afresh, whatever the last one was told
        state.forwards_told = null;
        state.forwards_error = null;
        forwards_tell(app);
        // And its mounts: the sockets of an agent that started again are not there yet
        state.mounts_error = null;
        mounts_tell(app);
        // And its shared folders: what it mounts is kept over there, but a new link is told
        // afresh, in case the table changed while it was away
        state.shared_told = null;
        state.shared_error = null;
        shared_tell(app);
        // And the ports of its database servers: a machine that restarted, or its docker, gave
        // each a port of docker's picking again, and their forwards come from it
        database_ports_follow(app, remote);
        return;
    }
    if (message.type === 'stats') {
        if (stats_keep(app, remote, message.stats) === false) {
            return;
        }
        doors_seen(app, remote, message.stats.doors_seen);
        // What a machine can be asked for is not fixed for the life of a link: a root half
        // installed while it is connected is a machine that can do more than it said at hello
        if (Array.isArray(message.stats.can) && (state.resources !== null)) {
            state.resources.can = message.stats.can;
        }

        // Nor is what it can give a program: a device is opened there, or closed, by hand too
        if ((message.stats.devices !== undefined) && (state.resources !== null)) {
            remote_devices_keep(app, remote, message.stats);
        }
        docker_look_again(app, remote);
        return;
    }
    if (message.type === 'forwards_counts') {
        forwards_counts_apply(app, remote, message.counts);
        return;
    }
    if (message.type === 'mounts_counts') {
        mounts_counts_apply(app, remote, message.counts);
        return;
    }
    if (message.type === 'reply') {
        call_answer(app, remote, message.id, message.ok, message.ok ? message.value : message.error);
        return;
    }
    if (message.type === 'log') {
        remote_said(app, remote, message);
        return;
    }
    if (message.type === 'door_started') {
        // Its door woke a service that slept: the container is up, and this end takes it in
        door_adopt(app, String(message.service));
        return;
    }
    if (message.type === 'program_end') {
        // A program of ours stopped by itself over there. The line about it came up the link
        // as every line does; this is the fact, for the restart policy to act on, with its last
        // lines for its page.
        program_ended(app, remote, message);
        return;
    }
    link_error(app, remote, {reason: 'unknown_message', type: String(message.type)});
}

// What the machine said, written here as it was written there — keeping the uid it had, so a
// group is one group on both ends and one grep finds it in either file. It hangs under the
// link it came in on, said once, the first time that group has anything to say here.
//
// It is that machine's word, and written as no more than that: under no group this end made,
// with no key that is not a word, and naming the remote its link belongs to, whatever the line
// says of itself. What could not be kept as it came is said once a link (link_error_once).
function remote_said(app, remote, message)
{
    // A line's group and sender have a shape, and a machine's that do not are not written: a
    // sender with a bracket or a space in it would be a line of another shape in this file
    if ((typeof message.group !== 'string') || (typeof message.sender !== 'string') || (log_ids_valid(message.group, message.sender) === false)) {
        link_error_once(app, remote, {reason: 'log_line_shape', group: String(message.group).slice(0, 40), sender: String(message.sender).slice(0, 40), then: 'not written, and said once for this link'});
        return;
    }
    const text = (typeof message.words === 'string') ? message.words : null;
    const words = ((message.words === null) || (typeof message.words !== 'object')) ? {} : message.words;
    const group = String(message.group);
    // Nor is a line under a group this end made: the one this link hangs under and every group
    // above it, the process's own among them, hold what serviceman did
    if (is_group_ours(group)) {
        link_error_once(app, remote, {reason: 'log_line_group', group, sender: message.sender, then: 'not written, and said once for this link'});
        return;
    }
    if (remote.state.groups.has(group) === false) {
        remote.state.groups.add(group);
        // Where that group hangs here: under the link it came in on. Over there it hangs under
        // whatever caused it on that machine, and that chain is that machine's own business.
        const here = log_scope.getStore();
        log_line(app, group, 'group_spawn', (here === undefined) ? undefined : {parent: here.uid});
    }
    if (message.sender === 'group_spawn') {
        // Said once, above, with the parent this end knows about
        return;
    }
    log_line(app, group, String(message.sender), (text === null) ? words_from_said(app, remote, message.sender, words) : text);
    // Its page says why the update did not take the moment the machine knows
    if ((message.sender === 'agent_update_failed') && (typeof words.reason === 'string')) {
        remote.state.update_refused = words.reason;
    }
    if (typeof message.service === 'string') {
        // What a call runs for it prints, so it is at work there
        remote_call_wait.heard(remote, message.service);
    }
    if ((message.service === apt_lane) && (text !== null)) {
        apt_said(app, remote, text);
        return;
    }
    if ((typeof message.service === 'string') && message.service.startsWith(k6_lane) && (text !== null)) {
        load_test_said(app, message.service, text);
        return;
    }
    if ((typeof message.service === 'string') && message.service.startsWith(docker_lane) && (text !== null)) {
        docker_shell_said.said(message.service, text);
        return;
    }
    service_said(app, (text === null) ? words : {service: message.service, text});
}

// Whether a uid is a group this end made for the link itself: the one it hangs under, or any
// above that, up to the process. A machine's line there would read as serviceman's own, and the
// line that says where its group hangs would name a group as its own parent.
function is_group_ours(uid)
{
    let group = log_scope.getStore();
    while ((group !== undefined) && (group !== null)) {
        if (group.uid === uid) {
            return true;
        }
        group = group.parent;
    }
    return false;
}

// The words of a machine's line, as this end writes them. `remote=` says whose words they are,
// which is this end's to say: it stands first, where no cut reaches it, and what the machine
// put under that key is not written. A key that is not a word is left out, and the line goes
// without it: one with a line break in it would start a line of its own in this file.
function words_from_said(app, remote, sender, said)
{
    const out = Object.assign(Object.create(null), {remote: remote.name});
    for (const key of Object.keys(said)) {
        if (RE_KEY.test(key) === false) {
            link_error_once(app, remote, {reason: 'log_line_key', sender, key: key.slice(0, 40), then: 'written without it, and said once for this link'});
            continue;
        }
        if (key !== 'remote') {
            out[key] = said[key];
            continue;
        }
        if ((said.remote !== null) && (said.remote !== remote.name)) {
            link_error_once(app, remote, {reason: 'log_line_remote', sender, claimed: String(said.remote).slice(0, 40), then: 'written as its own, and said once for this link'});
        }
    }
    return out;
}

// A request a door carried to a service is work that service did, though it never passed
// through here: the copies on that machine are as busy as the door says, and not stopped as idle
function doors_seen(app, remote, seen)
{
    if ((seen === undefined) || (seen === null)) {
        return;
    }
    const now = Date.now();
    for (const name of Object.keys(seen)) {
        const service = app.service_by_name[name];
        if (service === undefined) {
            continue;
        }
        const at = now - seen[name];
        for (const instance of service.state.instances) {
            if ((instance.remote === remote.name) && ((instance.last_activity_at === null) || (instance.last_activity_at < at))) {
                instance.last_activity_at = at;
            }
        }
        // A door kept it busy while this end thinks it sleeps — woken while serviceman was
        // away, or the word of it lost with a link: it is looked for and taken in
        door_adopt(app, name);
    }
}

// A service a door woke, taken in as one that was found running: the same as at boot, so its
// page says it runs and its idle clock starts now. One that already runs here is left alone.
function door_adopt(app, name)
{
    const service = app.service_by_name[name];
    if ((service === undefined) || service.state.instances.some(v => (v.phase === 'running') || (v.phase === 'starting'))) {
        return;
    }
    service_probe(app, service).catch(function (error) {
        log_event(app, 'service_adopt_error', {service: name, reason: error.message});
    });
}

// What moves on a machine, kept when it is of the shape its readers take it to be. Stats of
// another shape are left out, and the ones before go with them: the page then shows no number,
// where the last good ones would pass for now. Said once a link (link_error_once), for they
// come every few seconds. Answers whether they were kept.
// A machine whose hello found no docker is asked what it is again, a minute after the last look,
// for as long as its link lasts: a machine booting says hello before its docker daemon answers,
// and its docker, its docker services and its databases are shown and offered once it does. Any
// agent answers `resources`, the one a hello carries. One whose docker keeps its NVIDIA card from
// the apps is asked the same way: the agent asks its docker with each answer, not with each beat.
function docker_look_again(app, remote)
{
    const state = remote.state;
    if ((state.resources === null) || is_docker_in_order(state.resources) || ((Date.now() - state.docker_looked_at) < DOCKER_AGAIN_MS)) {
        return;
    }
    state.docker_looked_at = Date.now();
    const resources = state.resources;
    const had_docker = (resources.docker !== null);
    remote_call(app, remote, 'resources').then(function (said) {
        // A new hello while it answered said its own, and an answer of another shape is not kept
        if ((state.resources !== resources) || (remote_said_refusal('resources', said) !== null) || (said.docker === null)) {
            return;
        }
        resources.docker = said.docker;
        resources.docker_socket = said.docker_socket;
        resources.engine = said.engine;
        if (had_docker === false) {
            log_event(app, 'remote_docker_found', {remote: remote.name, docker: said.docker});
        }
        remotes_update(app);
    }, function (error) {
        log_event(app, 'remote_docker_look_error', {remote: remote.name, reason: error.message});
    });
}

function is_docker_in_order(resources)
{
    return (resources.docker !== null) && (['cdi', 'engine'].includes(resources.nvidia_lacks) === false);
}

function stats_keep(app, remote, stats)
{
    const odd = remote_said_refusal('stats', stats);
    if (odd !== null) {
        link_error_once(app, remote, {reason: 'stats_shape', part: odd, then: 'left out, and said once for this link'});
    }
    remote.state.stats = (odd === null) ? stats : null;
    return odd === null;
}

// Everything that goes wrong on a link says so in one line, written in one place
function link_error(app, remote, words)
{
    log_event(app, 'remote_link_error', Object.assign({remote: remote.name}, words));
}

// The same, said once a link for each reason and not once a line: a machine that sends a
// million lines that cannot be kept does not write a million lines here
function link_error_once(app, remote, words)
{
    if (remote.state.lines_refused[words.reason] === true) {
        return;
    }
    remote.state.lines_refused[words.reason] = true;
    link_error(app, remote, words);
}

// A stream refused or dropped for what the machine did: one opened before its hello or past the
// most it may have open (tunnel_inbound), one sent past its window or given room for bytes it
// was never sent (tunnel_stream). The stream alone is over, however often the machine does it:
// what one costs this host is bounded, and a link dropped for it is dialled again a second
// later, at the cost of every other stream and call on it. Said once a link for each reason.
function stream_refused(app, remote, words)
{
    if (words !== null) {
        link_error_once(app, remote, Object.assign(words, {then: 'that stream alone is over, and said once for this link'}));
    }
}

function call_answer(app, remote, id, ok, value)
{
    // A machine that had stopped answering answers again, late answers included: said once,
    // with how long it went without, and the file its link still carries
    const since = remote.state.unanswered_since;
    if ((since !== null) && (since !== undefined)) {
        remote.state.unanswered_since = null;
        log_event(app, 'remote_answering', Object.assign({remote: remote.name, after: format_duration_ms(Date.now() - since)}, link_carrying.words(link_carrying(remote.state, Date.now()))));
    }
    const call = remote.state.calls[id];
    if (call === undefined) {
        return;
    }
    delete remote.state.calls[id];
    clearTimeout(call.timer);
    if (ok) {
        call.resolve(value);
        return;
    }
    call.reject(new Error(`remote ${remote.name}: ${value}`));
}

// A link that drops takes every unanswered call with it; nothing is left waiting for a dead machine
function link_gone(app, remote, socket)
{
    const state = remote.state;
    if (state.socket !== socket) {
        return;
    }
    const held = format_duration_ms(Date.now() - state.connected_at);
    // Why it went, in the machine's own words where it said any, and in this end's words when
    // it stopped talking without a word
    const reason = (state.leaving === null) ? state.gone_reason : `it said it was ${state.leaving}`;
    state.leaving = null;
    state.gone_reason = null;
    state.socket = null;
    state.phase = 'offline';
    machine_restart.offline(app, remote);
    state.unanswered_since = null;
    state.left_at = Date.now();

    // One taken out of the config, or renamed, is known no more by this name
    if (app.remote_by_name[remote.name] !== undefined) {
        remote_linked_known(app, remote.name, state.left_at);
    }
    state.latency_ms = null;
    state.throughput_bps = null;
    state.measured_at = null;
    state.declared = [];
    for (const id of Object.keys(state.calls)) {
        const call = state.calls[id];
        delete state.calls[id];
        clearTimeout(call.timer);
        call.reject(new Error(`remote ${remote.name}: the link dropped before the answer came`));
    }
    for (const id of Object.keys(state.streams)) {
        stream_gone(state.streams[id], remote.name);
    }
    state.streams = {};
    state.streams_in = 0;
    state.stat_refused = {};
    log_event(app, 'remote_offline', {remote: remote.name, held, reason: ((reason === null) || (reason === undefined)) ? undefined : reason});
    remote_services_lost(app, remote);
}

// Every request in flight through the link ends where it stands; nothing waits for a dead machine
function stream_gone(found, name)
{
    const dropped = new Error(`the link to remote ${name} dropped`);
    dropped.code = 'ECONNRESET';
    found.tunnel_gone(dropped);
}

function services_wake(app, remote)
{
    const promise = remote_services_wake(app, remote);
    promise.catch(function (error) {
        log_event(app, 'remote_service_error', {remote: remote.name, reason: error.message});
    });
}

function measure_now(app, remote)
{
    const promise = remote_measure(app, remote);
    promise.then(function () {
        log_event(app, 'remote_measure_ok', {remote: remote.name, latency_ms: remote.state.latency_ms, speed: `${format_bytes(remote.state.throughput_bps)}/s`});
    }, function (error) {
        log_event(app, 'remote_measure_error', {remote: remote.name, reason: error.message});
    });
}

// What the machine said it is, for the line that says it is online
function machine_words(resources)
{
    return {
        machine: resources.hostname,
        cpu: resources.cpu.count,
        ram: format_bytes(resources.mem.total),
        disk_free: format_bytes(resources.disk.free),
        docker: (resources.docker === null) ? 'none' : resources.docker,
    };
}

module.exports = remote_attach;
