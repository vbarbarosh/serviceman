const EventEmitter = require('events');
const agent_peer_stream = require('./agent_peer_stream');
const link_read = require('../../helpers/link_read');
const link_send = require('../../helpers/link_send');

// A step of a copy asked straight of the agent of the machine it is on (agent_peer_copy there),
// read here as a file or a tar of this machine is: `open` once that agent opened the copy to this
// one, then `data` and `end`, or `error` with that disk's own words. What is wrong with the way
// between the two machines, and not with the disk, is an error with a code of its own:
//
//     EPEERAWAY   nobody answered where that agent listens
//     EPEERLOST   it answered, and did not see the step through: `lies` when it sent more
//                 than was asked, so what it sent before is not to be kept either
//
//     target = {peer: {addresses, port}, id, secret, read: {path, start, end}}, or in place of
//     read tar: {dir, names}, or box: {} for the whole of a folder a container writes
function agent_copy_ask(target)
{
    const out = new EventEmitter();
    const peer = {addresses: target.peer.addresses, port: target.peer.port, token: target.secret};
    const most = (target.read === undefined) ? Infinity : target.read.end - target.read.start + 1;
    let socket = null;
    let over = false;
    let bytes = 0;
    out.pause = function () {
        if (socket !== null) {
            socket.pause();
        }
    };
    out.resume = function () {
        if (socket !== null) {
            socket.resume();
        }
    };
    out.destroy = function () {
        over = true;
        if (socket !== null) {
            socket.destroy();
        }
    };

    function fail(error, words) {
        if (over) {
            return;
        }
        out.destroy();
        out.emit('error', Object.assign(error, words));
    }

    function frame_read(kind, body) {
        if (over) {
            return;
        }
        if (kind === 'd') {
            bytes += body.length;
            if (bytes > most) {
                fail(new Error(`it sent more than the ${most} bytes asked for`), {code: 'EPEERLOST', lies: true});
                return;
            }
            out.emit('data', body);
            return;
        }
        if (kind === 'e') {
            out.destroy();
            out.emit('end');
            return;
        }
        fail(error_from_body(body), {});
    }

    agent_peer_stream(peer, 'copy', target.id).then(function (opened) {
        socket = opened;
        socket.on('error', function (error) {
            fail(error, {code: 'EPEERLOST'});
        });
        if (over) {
            socket.destroy();
            return;
        }
        socket.on('close', function () {
            fail(new Error('the connection ended'), {code: 'EPEERLOST'});
        });
        link_send(socket, 'o', Buffer.from(JSON.stringify({read: target.read, tar: target.tar, box: target.box})));
        out.emit('open');
        link_read(socket, frame_read);
    }).catch(function (error) {
        fail(error, {code: (error.reached === true) ? 'EPEERLOST' : 'EPEERAWAY'});
    });
    return out;
}

// What went wrong with the disk over there, in its own words; a frame that says none is a way
// that broke
function error_from_body(body)
{
    try {
        const said = JSON.parse(body.toString('utf8'));
        return Object.assign(new Error(String(said.message)), (typeof said.code === 'string') ? {code: said.code} : {});
    }
    catch {
        return Object.assign(new Error('it said what is no error'), {code: 'EPEERLOST'});
    }
}

module.exports = agent_copy_ask;
