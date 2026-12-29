const agent_box_tar_get = require('./agent_box_tar_get');
const agent_copy_grant = require('./agent_copy_grant');
const agent_file_get = require('./agent_file_get');
const agent_peer_stream = require('./agent_peer_stream');
const agent_say = require('./agent_say');
const agent_secret_same = require('./agent_secret_same');
const agent_stream_refuse = require('./agent_stream_refuse');
const agent_tar_get = require('./agent_tar_get');
const fs = require('fs');
const link_read = require('../../helpers/link_read');
const link_send = require('../../helpers/link_send');
const log_uid = require('../../helpers/log_uid');
const object_from_line = require('../../helpers/object_from_line');

// How much of an id the log says: whoever reaches the peer port writes it as they like
const ID_CHARS = 16;

// A step of a copy read from this machine by the agent of the machine it goes to, at /copy/<id>
// of the peer port: opened to whoever has that copy's own secret (agent_copy_grant), and for what
// was granted alone. Answered 101, then in the frames of a link:
//
//     in     o  {read: {path, start, end}} or {tar: {dir, names}}, one ask a stream; a path is
//               told from what was granted, `.` being that file or folder itself; {box: {}} for
//               the whole of what was granted to be read as root, by docker
//     out    d  bytes
//            e  all of them went
//            x  {code, message}: the disk's own words, or EPEERREFUSED for what is not granted
//
// A refusal is a line in the log, as another stream's is, and never says the secret.
function agent_peer_copy(options, req, socket, head)
{
    const id = req.url.slice('/copy/'.length);
    const grant = agent_copy_grant.of(id);
    if ((grant === null) || (agent_secret_same(String(req.headers['x-serviceman-peer'] || ''), grant.secret) === false)) {
        const reason = 'no copy under that name and secret is open here';
        const group = log_uid();
        agent_say(group, 'group_spawn', undefined);
        agent_say(group, 'peer_copy_refused', {id: id.slice(0, ID_CHARS), refused: reason});
        agent_stream_refuse(socket, 403, reason);
        return;
    }

    // A copy takes one step after the other: a stream left behind by a step before ends here
    if (grant.stream !== null) {
        grant.stream.destroy();
    }
    grant.stream = socket;
    let source = null;
    socket.on('end', function () {
        socket.destroy();
    });
    socket.on('close', function () {
        if (source !== null) {
            source.destroy();
        }
    });
    socket.on('drain', function () {
        if (source !== null) {
            source.resume();
        }
    });
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nconnection: Upgrade\r\nupgrade: ${agent_peer_stream.STREAM_UPGRADE}\r\n\r\n`);
    if (head.length > 0) {
        socket.unshift(head);
    }
    link_read(socket, function (kind, body) {
        if (socket.destroyed || (source !== null)) {
            return;
        }
        try {
            source = source_open(options, grant, (kind === 'o') ? object_from_line(body.toString('utf8')) : null);
        }
        catch (error) {
            const group = log_uid();
            agent_say(group, 'group_spawn', undefined);
            agent_say(group, 'peer_copy_ask_refused', {id, refused: error.message});
            gone_say(socket, 'EPEERREFUSED', error.message);
            return;
        }
        source.on('data', function (chunk) {
            grant.bytes += chunk.length;
            if (link_send(socket, 'd', chunk) === false) {
                source.pause();
            }
        });
        source.on('error', function (error) {
            gone_say(socket, error.code, error.message);
        });
        source.on('end', function () {
            link_send(socket, 'e', Buffer.alloc(0));
            socket.end();
        });
    });
}

// What is asked, opened within what was granted; thrown when it is not in it
function source_open(options, grant, ask)
{
    if (grant.box !== null) {
        if ((ask === null) || (ask.box === null) || (typeof ask.box !== 'object')) {
            throw new Error('this copy is of a whole folder, read as root, and of nothing in it');
        }
        return agent_box_tar_get(options, {source: grant.box});
    }

    // Granted by where it really was: a link put under its name since leads somewhere else
    if (fs.realpathSync(grant.path) !== grant.path) {
        throw new Error('EPERM: what is copied was moved away, and a link stands in its place');
    }
    const [read, tar] = (ask === null) ? [undefined, undefined] : [ask.read, ask.tar];
    try {
        if ((read !== null) && (typeof read === 'object')) {
            return agent_file_get({path: read.path, start: read.start, end: read.end, root: grant.path});
        }
        if ((tar !== null) && (typeof tar === 'object')) {
            return agent_tar_get({dir: tar.dir, names: tar.names, paths: true, root: grant.path});
        }
    }
    catch (error) {
        // Its words are of a token's folders, and there is none here
        if (error.code === 'EACCES') {
            throw new Error('EPERM: a name of the copy leads out of what is copied, through a link or by itself');
        }
        throw error;
    }
    throw new Error('a copy asks for a file to read, or for the names of a tar');
}

function gone_say(socket, code, message)
{
    link_send(socket, 'x', Buffer.from(JSON.stringify({code, message})));
    socket.end();
}

module.exports = agent_peer_copy;
