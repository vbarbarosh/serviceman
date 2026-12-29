const EventEmitter = require('events');
const agent_box_argv = require('./agent_box_argv');
const agent_box_stream = require('./agent_box_stream');
const agent_shell = require('./agent_shell');
const tar_parser = require('../../../modules/file_manager/server/tar_parser');

// What a tar of agent_box_tar_get becomes on this machine: a folder that is there already, or a
// docker volume, made when it is not there, with the labels it had, so compose takes it for its own.
// Every name has the owner and the mode the tar gives it, the folder itself too. It answers the way
// a socket does, and the one line it says back is what was written: {path, files, bytes}.
//
//     target = {source, labels}
//     source   a path from /, or the name of a docker volume
//     labels   a volume's, {name: value}, or left out
function agent_box_tar_put(options, target)
{
    const source = String(target.source);
    const box = agent_box_stream(options, {source, write: true, argv: ['tar', '-C', agent_box_argv.INSIDE, '-xpf', '-', '--numeric-owner']}, function () {
        return source.startsWith('/') ? null : volume_make(options, source, target.labels);
    });
    const parser = tar_parser();
    const out = new EventEmitter();
    let follows = true;
    let files = 0;
    let bytes = 0;
    out.destroyed = false;

    // The file on its way, for whoever says how far it is: {name, size, done}, size null for a folder
    out.now = null;
    out.setNoDelay = function () {};
    out.write = function (chunk, done) {
        bytes += chunk.length;
        follows = follows && names_read(chunk);
        box.write(chunk, done);
    };
    out.end = function () {
        box.end();
    };

    // Nothing comes back until the end, so there is nothing to hold back
    out.pause = function () {};
    out.resume = function () {};
    out.destroy = function () {
        out.destroyed = true;
        box.once('close', () => out.emit('close'));
        box.destroy();
    };
    box.on('error', function (error) {
        if (out.destroyed === false) {
            out.emit('error', error);
        }
    });
    box.on('end', function () {
        out.emit('data', Buffer.from(`${JSON.stringify({path: source, files, bytes})}\n`));
        out.emit('end');
        out.destroyed = true;
        out.emit('close');
    });

    // Which file goes by, from the tar's own headers. False once they are none it can follow: tar
    // itself is the one to say what is wrong with them, and the names stop here
    function names_read(chunk) {
        let pieces;
        try {
            pieces = parser.push(chunk);
        }
        catch {
            return false;
        }
        for (const piece of pieces) {
            if (piece.type === 'file') {
                files++;
                out.now = {name: piece.name, size: piece.size, done: 0};
            }
            else if (piece.type === 'dir') {
                out.now = {name: piece.name, size: null, done: 0};
            }
            else if (piece.type === 'hard_link') {
                files++;
            }
            else if ((piece.type === 'data') && (out.now !== null)) {
                out.now.done += piece.bytes.length;
            }
        }
        return true;
    }

    return out;
}

// docker volume create answers with the name of a volume that is there already, its labels as they are
async function volume_make(options, name, labels)
{
    const words = Object.entries(((labels === undefined) || (labels === null)) ? {} : labels).flatMap(v => ['--label', `${v[0]}=${v[1]}`]);
    const made = await agent_shell([options.docker, 'volume', 'create'].concat(words, [name]));
    if (made.ok === false) {
        throw new Error(`docker volume create ${name}: ${made.stderr}`);
    }
}

module.exports = agent_box_tar_put;
