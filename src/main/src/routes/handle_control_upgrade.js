const control_allowed = require('../control_allowed');
const control_caller = require('../helpers/control_caller');
const control_host_allowed = require('../control_host_allowed');
const control_same_origin = require('../control_same_origin');
const control_token_live = require('../helpers/control_token_live');
const control_token_refusal = require('../helpers/control_token_refusal');
const docker_container_name = require('../helpers/docker_container_name');
const docker_exec_connect = require('../helpers/docker_exec_connect');
const docker_exec_open = require('../helpers/docker_exec_open');
const docker_exec_resize = require('../helpers/docker_exec_resize');
const fence_before = require('../helpers/fence_before');
const handle_remote_upgrade = require('./handle_remote_upgrade');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const log_bind = require('../helpers/log_bind');
const log_event = require('../helpers/log_event');
const log_group_from = require('../helpers/log_group_from');
const remote_call = require('../helpers/remote_call');
const remote_can = require('../helpers/remote_can');
const remote_from_instance = require('../helpers/remote_from_instance');
const streams_of = require('../helpers/streams_of');
const term_name_valid = require('../../../helpers/term_name_valid');
const term_size_read = require('../helpers/term_size_read');
const term_size_valid = require('../../../helpers/term_size_valid');
const terminal_attach = require('../../../../modules/terminal/server/terminal_attach');
const terminal_guard = require('../../../../modules/terminal/server/terminal_guard');
const terminal_record_begin = require('../helpers/terminal_record_begin');
const terminal_refuse = require('../../../../modules/terminal/server/terminal_refuse');
const token_fence = require('../helpers/token_fence');
const token_terminals_sized = require('../helpers/token_terminals_sized');
const token_use_shell = require('../helpers/token_use_shell');
const tunnel_open = require('../helpers/tunnel_open');
const ws = require('ws');

const REMOTE_PATH = '/api/v1/remote';
const SHELL_PATH = '/api/v1/shell';
const RE_STREAM = /^\/api\/v1\/streams\/([^/]+)$/;
// Why a stream was not joined, in the words of the token's history
const JOIN_REFUSED_SAID = {
    no_such_stream: 'no such stream: joined already, or gone a minute after it was made',
    not_its_stream: 'the stream was made for another caller',
};

const sockets = new ws.WebSocketServer({noServer: true});

// The long-lived doors of the control port: a shell pane into a container or a machine,
// through the Terminal module; a stream that goes both ways, a terminal's join, at the address
// its command answered; and the link an agent on another machine dials in on
function handle_control_upgrade(app, req, socket, head)
{
    const url = url_asked(req);
    // An address that is none (`//` reads as a host with no name) is nobody's door
    if (url === null) {
        socket.destroy();
        return;
    }
    if (url.pathname === REMOTE_PATH) {
        handle_remote_upgrade(app, req, socket, head);
        return;
    }
    const stream_asked = RE_STREAM.exec(url.pathname);
    if ((url.pathname !== SHELL_PATH) && (stream_asked === null)) {
        socket.destroy();
        return;
    }
    if ((control_allowed(app, req) === false) || (control_host_allowed(app, req) === false)) {
        log_group_from(socket.log_group, function () {
            log_event(app, 'shell_refused', {from: socket.remoteAddress, reason: 'not_this_machine'});
        });
        socket.destroy();
        return;
    }
    if (control_same_origin(req) === false) {
        log_group_from(socket.log_group, function () {
            log_event(app, 'shell_cross_site_refused', {from: socket.remoteAddress, origin: req.headers.origin});
        });
        socket.destroy();
        return;
    }
    // A shell is the owner's, and a kept terminal of a machine also an agent's whose token has
    // the terminals right on that machine
    const caller = control_caller(app, req);
    const joined = (stream_asked === null) ? null : stream_join(app, caller, stream_asked[1]);
    const refused = (joined === null) ? shell_refusal(caller, url) : joined.refused;
    const token = ((caller === null) || caller.owner) ? null : caller.token;
    const asked = ((joined === null) || (joined.join === null)) ? {term: url.searchParams.get('term'), remote: url.searchParams.get('remote')} : {term: joined.join.term, remote: joined.join.remote};
    if (refused !== null) {
        log_group_from(socket.log_group, function () {
            log_event(app, 'shell_refused', {from: socket.remoteAddress, token: (token === null) ? null : token.label, reason: refused});
            if (token !== null) {
                const said = Object.hasOwn(JOIN_REFUSED_SAID, refused) ? JOIN_REFUSED_SAID[refused] : `the token ${JSON.stringify(token.label)} ${refused}`;
                token_use_shell(app, token, req, socket, Object.assign({refused: said}, asked));
            }
        });
        socket.destroy();
        return;
    }

    // The shell as the token's history has it, null for the owner's
    const use = (token === null) ? null : log_group_from(socket.log_group, function () {
        log_event(app, 'control_token_used', {token: token.label, method: 'GET', path: (joined === null) ? `/api/v1/shell?remote=${asked.remote}&term=${asked.term}` : url.pathname});
        const live = token_use_shell(app, token, req, socket, Object.assign({refused: null}, asked));

        // Revoked or changed while it is open, the shell is cut (control_token_sweep)
        control_token_live(app, token, Object.assign(terminals_right(asked.remote), {fence: token_fence(token)}), socket, socket, live);
        return live.use;
    });
    if (app.config.control.shell === false) {
        if (use !== null) {
            use.error = 'shells are off here: control.shell is false in the config';
        }
        socket.destroy();
        return;
    }
    sockets.handleUpgrade(req, socket, head, function (client) {
        if (use !== null) {
            use.status = 101;
        }
        terminal_guard(client);
        log_group_from(socket.log_group, function () {
            const machine = url.searchParams.get('remote');
            const container = url.searchParams.get('container');
            const joiner = (use === null) ? null : {token, use};
            let promise;
            if (joined !== null) {
                promise = machine_join(app, client, joined.join.remote, joined.join.term, url_size(url), joiner);
            }
            else if (machine === null) {
                promise = shell_join(app, client, url.searchParams.get('service'), parseInt(url.searchParams.get('slot') || '1', 10));
            }
            else if (container === null) {
                promise = machine_join(app, client, machine, url.searchParams.get('term'), url_size(url), joiner);
            }
            else {
                promise = container_join(app, client, machine, container);
            }
            promise.catch(function (error) {
                if (use !== null) {
                    use.error = error.message;
                }
                terminal_refuse(client, error.message);
            });
        });
    });
}

// The address a handshake asks for, or null when what it sent is no address
function url_asked(req)
{
    try {
        return new URL(req.url, 'http://serviceman.invalid');
    }
    catch {
        return null;
    }
}

// Why this caller may not open this shell, or null when it may: no token, or one of an agent
// asking for anything but a kept terminal of its own machine
function shell_refusal(caller, url)
{
    if (caller === null) {
        return 'no_token';
    }
    if (caller.owner) {
        return null;
    }
    const remote = url.searchParams.get('remote');
    const kept = (remote !== null) && (url.searchParams.get('term') !== null) && (url.searchParams.get('container') === null) && (url.searchParams.get('service') === null);
    return control_token_refusal(kept ? terminals_right(remote) : null, caller.token);
}

// What joining a kept terminal of a machine needs, as the Terminal module's manifest has it
function terminals_right(remote)
{
    return {right: 'terminals', said: 'use the terminals', fenced: 'terminals_fenced', remote};
}

// The terminal a stream joins, taken from it once, or why this caller may not: no token, a
// stream never made, joined already or gone a minute later, or one an agent's token made for
// another, or whose right to the terminals it has lost since
function stream_join(app, caller, id)
{
    if (caller === null) {
        return {refused: 'no_token', join: null};
    }
    const stream = streams_of(app).get(id);
    if ((stream === undefined) || (stream.kind !== 'both')) {
        return {refused: 'no_such_stream', join: null};
    }
    if ((caller.owner === false) && (stream.token !== caller.token.id)) {
        return {refused: 'not_its_stream', join: null};
    }
    const join = stream.take();
    const refused = caller.owner ? null : control_token_refusal(terminals_right(join.remote), caller.token);
    return {refused, join};
}

// GET /api/v1/shell (query)
async function shell_join(app, client, name, slot)
{
    const service = app.service_by_name[name];
    if (service === undefined) {
        throw new Error(`no service named ${name}`);
    }
    if (service.type !== 'docker') {
        throw new Error(`a ${service.type} service has no container of its own to enter`);
    }
    const instance = service.state.instances.find(v => v.slot === slot);
    if ((instance === undefined) || (instance.phase !== 'running')) {
        throw new Error(`${service.name} is not running — start it first`);
    }
    const remote = remote_from_instance(app, service, instance);
    const connect = docker_exec_connect(app, remote);
    const container_name = docker_container_name(service, slot);
    if (container_name === null) {
        throw new Error(`${service.name} runs no container that publishes port ${service.port} — start it again`);
    }
    const exec = await docker_exec_open(connect, container_name, {cols: 80, rows: 24});
    log_event(app, 'shell_begin', {service: service.name, instance: slot, container: container_name, remote: remote.name});
    terminal_attach(client, exec.stream, {
        note: `a shell in ${container_name} on remote ${remote.name}`,
        resize: function (size) {
            docker_exec_resize(connect, exec.id, size);
        },
        end: log_bind(function () {
            log_event(app, 'shell_end_ok', {service: service.name, instance: slot});
        }),
    });
}

// GET /api/v1/shell (query)
// A shell in any container of a machine, the one the Docker tab picked: docker exec through
// the link, joined to the pane by the Terminal module
async function container_join(app, client, name, container)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        throw new Error(`no remote named ${name}`);
    }
    if (remote.state.phase !== 'online') {
        throw new Error(`${name} is not connected`);
    }
    if (/^[0-9a-f]{12,64}$/.test(container) === false) {
        throw new Error(`${JSON.stringify(container)} is not a container id`);
    }
    const connect = docker_exec_connect(app, remote);
    const exec = await docker_exec_open(connect, container, {cols: 80, rows: 24});
    log_event(app, 'shell_begin', {remote: remote.name, container: container.slice(0, 12)});
    terminal_attach(client, exec.stream, {
        note: `a shell in container ${container.slice(0, 12)} on ${remote.name}`,
        resize: function (size) {
            docker_exec_resize(connect, exec.id, size);
        },
        end: log_bind(function () {
            log_event(app, 'shell_end_ok', {remote: remote.name, container: container.slice(0, 12)});
        }),
    });
}

// GET /api/v1/shell (query)
// A terminal on the machine itself, as the user its agent runs as: the same door the
// container shell uses, with a pty at the far end instead of docker. With `term` it joins that
// terminal kept running on the machine, made when there is none, and leaving it leaves it running.
// `cols` and `rows` on the URL give the size it opens at; a kept terminal joined without them
// keeps its own until the joiner sends a resize, and a new one starts at 80×24. One joined with
// a token is recorded, whole, as it passes through here (terminal_record_begin); the owner's own
// is not. A token whose terminals are fenced (token_fence) joins those of its own fence alone.
//
//     size     {cols, rows}, or null for none named
//     joiner   {token, use}, the token it is joined with and its use, or null for the owner
async function machine_join(app, client, name, term, size, joiner)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        throw new Error(`no remote named ${name}`);
    }
    if (remote.state.phase !== 'online') {
        throw new Error(`${name} is not connected`);
    }
    // An agent from before machine shells dies on a stream target it does not know — asking it
    // would cost the whole link, and every service it carries with it
    if (remote_can(remote, 'machine_shell') === false) {
        throw new Error(`the agent on ${name} is from before machine shells — its page says how it updates`);
    }
    // An older agent would open a plain shell for a terminal it was asked to keep
    if ((term !== null) && (remote_can(remote, 'term_list') === false)) {
        throw new Error(`the agent on ${name} is from before kept terminals — its page says how it updates`);
    }
    if ((term !== null) && (term_name_valid(term) === false)) {
        throw new Error(`a terminal name is letters, digits, - and _, at most 64 of them: ${JSON.stringify(term)}`);
    }
    const fence = (joiner === null) ? null : token_fence(joiner.token);
    const before = (fence === null) ? null : fence_before(remote, fence);
    if (before !== null) {
        throw new Error(`the agent on ${name} is from before ${before} — its page says how it updates`);
    }
    if (fence !== null) {
        // Made or refused by a call of its own, whose answer says why: a stream that ends does not
        await remote_call(app, remote, 'term_create', Object.assign({name: term, fence}, size));
    }
    const shell = (size === null) ? {} : {cols: size.cols, rows: size.rows};
    if (term === null) {
        Object.assign(shell, {cols: 80, rows: 24}, size);
    }
    else {
        shell.term = term;
        shell.fence = fence;
    }
    const stream = tunnel_open(remote, {shell});
    if (term === null) {
        log_event(app, 'shell_begin', {remote: remote.name, container: 'none — the machine itself'});
    }
    else {
        log_event(app, 'shell_begin', {remote: remote.name, container: 'none — the machine itself', term});
    }
    if ((term !== null) && (size !== null)) {
        token_terminals_sized(app, remote.name, term, size);
    }
    const record = (joiner === null) ? null : terminal_record_begin(app, stream, {
        token: joiner.token,
        use: joiner.use,
        remote: remote.name,
        term,
        size: (size === null) ? term_size_read(app, remote, term) : size,
    });
    terminal_attach(client, (record === null) ? stream : record.stream, {
        note: (term === null) ? `a shell on ${remote.name}, as the user its agent runs as` : `the terminal ${term} on ${remote.name}: it keeps running when this page closes`,
        resize: function (size) {
            const promise = remote_call(app, remote, 'shell_resize', {id: stream.id, cols: size.cols, rows: size.rows});

            // The link answers or it does not; the terminal keeps its old size either way
            promise.then(() => token_terminals_sized(app, remote.name, term, size)).catch(ignore);
        },
        end: log_bind(function () {
            log_event(app, 'shell_end_ok', {remote: remote.name});
        }),
    });
}

// The size a join names on its URL, `?cols=120&rows=40`, or null for none or one no terminal has
function url_size(url)
{
    const cols = Number(url.searchParams.get('cols'));
    const rows = Number(url.searchParams.get('rows'));
    return term_size_valid(cols, rows) ? {cols, rows} : null;
}

module.exports = handle_control_upgrade;
