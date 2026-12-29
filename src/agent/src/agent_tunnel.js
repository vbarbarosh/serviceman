const agent_box_tar_get = require('./agent_box_tar_get');
const agent_box_tar_put = require('./agent_box_tar_put');
const agent_copy_fetch = require('./agent_copy_fetch');
const agent_file_get = require('./agent_file_get');
const agent_file_part_put = require('./agent_file_part_put');
const agent_file_put = require('./agent_file_put');
const agent_fs_tree = require('./agent_fs_tree');
const agent_fs_watch = require('./agent_fs_watch');
const agent_machine_shell = require('./agent_machine_shell');
const agent_net_test = require('./agent_net_test');
const agent_path_expand = require('./agent_path_expand');
const agent_tar_get = require('./agent_tar_get');
const agent_tar_put = require('./agent_tar_put');
const link_send_stream = require('../../helpers/link_send_stream');
const net = require('net');
const sftp_stream = require('../../helpers/sftp_stream');
const tunnel_window = require('../../helpers/tunnel_window');

const LAST_ID = 0xffffffff;

// The far end of a tunnelled stream: a real socket to something on this machine
function agent_tunnel(state, kind, body, options)
{
    const id = body.readUInt32BE(0);
    const rest = body.subarray(4);
    if (kind === 'o') {
        stream_open(state, id, JSON.parse(rest.toString('utf8')), options);
        return;
    }
    const found = state.streams[id];
    if (found === undefined) {
        // A stream this end already dropped; the frames still on the way mean nothing
        return;
    }
    if (kind === 'd') {
        stream_write(state, found, rest);
        return;
    }
    if (kind === 'e') {
        found.far_ended = true;
        found.socket.end();
        return;
    }
    if (kind === 'r') {
        stream_credit(found, rest.readUInt32BE(0));
        return;
    }
    // The far end is gone. Done, not broken, after it said it had sent all: what it sent is
    // still on its way to the reader here, so the socket ends once that is written rather than
    // going at once. Gone before it said so is a stream cut off, a copy cancelled: it goes now
    if (found.far_ended && gone_done(rest)) {
        stream_forget(state, found);
        return;
    }
    stream_drop(state, found, null);
}

// Whether the far end said it went with no error: an `x` with no code
function gone_done(body)
{
    try {
        return (JSON.parse(body.toString('utf8')).code === undefined);
    }
    catch {
        return false;
    }
}

// The far end is usually a socket; a target that says `shell` is a pty on this machine, and
// one that says `file` or `part` is a file, or a part of one, being written here, and `tar_put`
// many files in one tar; `box_tar` and `box_put` are such a tar read or written as root, by docker.
// Each of them answers the way a socket does, which is the whole of what a tunnelled stream asks
// of its end.
function stream_open(state, id, target, options)
{
    let socket;
    try {
        socket = target_socket(target, options);
    }
    catch (error) {
        // A target this agent cannot open — a kind from a newer host above all — is one dead
        // stream, never a dead link
        link_send_stream(state.link, 'x', id, Buffer.from(JSON.stringify({code: 'EBADTARGET', message: error.message})));
        return;
    }
    stream_attach(state, id, socket, tunnel_window(target));
    // A file the host writes here: while one comes in, a host heard from not at all is a way
    // that stands (agent_serve)
    state.streams[id].file_in = ((target.file !== undefined) || (target.part !== undefined) || (target.tar_put !== undefined) || (target.box_put !== undefined));
}

// A socket at this end of a stream, whichever end opened it: its bytes go out as frames, what
// it is sent is written to it, and it says one word when it is over. It sends no more than its
// window unread (tunnel_window), and no more while the link has not taken what it sent.
function stream_attach(state, id, socket, window_bytes)
{
    const found = {id, socket, credit: window_bytes, ended: false, far_ended: false, gone: false};
    state.streams[id] = found;
    socket.setNoDelay(true);
    socket.on('data', function (chunk) {
        // The far end is gone: nobody reads it there
        if (found.gone) {
            return;
        }
        found.credit -= chunk.length;
        const room = link_send_stream(state.link, 'd', id, chunk);
        if ((found.credit <= 0) || (room === false)) {
            socket.pause();
        }
        if (room === false) {
            state.link.once('drain', function () {
                stream_resume(found);
            });
        }
    });
    socket.on('end', function () {
        found.ended = true;
        link_send_stream(state.link, 'e', id);
    });
    socket.on('error', function (error) {
        stream_drop(state, found, error);
    });
    socket.on('close', function () {
        stream_drop(state, found, null);
    });
}

function target_socket(target, options)
{
    if (target.shell !== undefined) {
        return agent_machine_shell(target.shell);
    }
    if (target.file !== undefined) {
        return agent_file_put(target.file);
    }
    if (target.part !== undefined) {
        return agent_file_part_put(target.part);
    }
    if (target.tar_put !== undefined) {
        return agent_tar_put(target.tar_put);
    }
    if (target.read !== undefined) {
        return agent_file_get(target.read);
    }
    if (target.tar !== undefined) {
        return agent_tar_get(target.tar);
    }
    if (target.box_tar !== undefined) {
        return agent_box_tar_get(options, target.box_tar);
    }
    if (target.box_put !== undefined) {
        return agent_box_tar_put(options, target.box_put);
    }
    if (target.copy !== undefined) {
        return agent_copy_fetch(options, target.copy);
    }
    if (target.watch !== undefined) {
        return agent_fs_watch(target.watch);
    }
    if (target.sink !== undefined) {
        return agent_net_test.sink(target.sink);
    }
    if (target.pour !== undefined) {
        return agent_net_test.pour(target.pour);
    }
    if (target.tree !== undefined) {
        return agent_fs_tree(target.tree);
    }
    if (target.sftp !== undefined) {
        // A folder of this machine, mounted on another (agent_mounts there): that one sees the
        // folder and nothing outside it
        return sftp_stream(agent_path_expand(String(target.sftp.path)), {read_only: target.sftp.mode !== 'rw'});
    }
    if (target.path !== undefined) {
        return net.connect({path: agent_path_expand(target.path)});
    }
    return net.connect({host: (target.host === undefined) ? '127.0.0.1' : target.host, port: target.port});
}

function stream_write(state, found, chunk)
{
    if (found.socket.destroyed) {
        return;
    }
    found.socket.write(chunk, function () {
        if (found.gone === false) {
            link_send_stream(state.link, 'r', found.id, bytes_body(chunk.length));
        }
    });
}

function stream_credit(found, bytes)
{
    found.credit += bytes;
    stream_resume(found);
}

function stream_resume(found)
{
    if ((found.gone === false) && (found.credit > 0)) {
        found.socket.resume();
    }
}

// The far end went done: nothing is said back, the socket ends once what it was sent is
// written, and the stream is forgotten
function stream_forget(state, found)
{
    found.gone = true;
    delete state.streams[found.id];
    found.socket.end();
}

// Says once that the stream is over, then forgets it
function stream_drop(state, found, error)
{
    if (found.gone) {
        return;
    }
    found.gone = true;
    delete state.streams[found.id];
    link_send_stream(state.link, 'x', found.id, Buffer.from(JSON.stringify(gone_from_error(error))));
    found.socket.destroy();
}

function gone_from_error(error)
{
    if (error === null) {
        return {};
    }
    return {code: (error.code === undefined) ? 'ECONNRESET' : error.code, message: error.message};
}

function bytes_body(bytes)
{
    const out = Buffer.allocUnsafe(4);
    out.writeUInt32BE(bytes, 0);
    return out;
}

// A stream this end opens, which is one thing and no more: something knocked at the http
// socket of this machine, and serviceman is being asked to answer it. The numbers are split so
// both ends may open streams on one link — this machine takes the odd ones.
agent_tunnel.open = function (state, socket, target) {
    const id = free_id(state);
    link_send_stream(state.link, 'o', id, Buffer.from(JSON.stringify(target)));
    stream_attach(state, id, socket, tunnel_window.WINDOW_BYTES);
    return id;
};

function free_id(state)
{
    for (;;) {
        state.next_stream_id = (state.next_stream_id + 2 >= LAST_ID) ? 1 : state.next_stream_id + 2;
        if (state.streams[state.next_stream_id] === undefined) {
            return state.next_stream_id;
        }
    }
}

module.exports = agent_tunnel;
