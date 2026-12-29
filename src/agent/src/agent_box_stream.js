const EventEmitter = require('events');
const agent_box_argv = require('./agent_box_argv');
const agent_box_image = require('./agent_box_image');
const agent_shell = require('./agent_shell');
const child_process = require('child_process');
const crypto = require('crypto');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');

// docker's own hint under its error, which says nothing of the error
const RE_HINT = /^(Run 'docker .*--help'|See 'docker .*--help')/;

// A command run in a box (agent_box_argv), its bytes as they come. It answers the way a socket
// does, so the tunnel and a copy carry it without knowing the difference: what the command prints
// comes as data, what is written to it is its input, `end` comes when it ended with 0, and
// anything else is an error with the command's own words.
//
// destroy() ends the container too, by its name: docker's command, killed, leaves the container
// it started running.
//
//     box       {source, write, argv}, as agent_box_argv takes it
//     prepare   what is to be done before the container is made, or left out
function agent_box_stream(options, box, prepare)
{
    const name = `serviceman-box-${crypto.randomBytes(6).toString('hex')}`;
    const out = new EventEmitter();
    const said = [];

    // What was asked of the command before it was there
    const early = [];
    let child = null;
    out.destroyed = false;
    out.setNoDelay = function () {};
    out.write = function (chunk, done) {
        asked(() => child.stdin.write(chunk, done));
    };
    out.end = function () {
        asked(() => child.stdin.end());
    };
    out.pause = function () {
        asked(() => child.stdout.pause());
    };
    out.resume = function () {
        asked(() => child.stdout.resume());
    };
    out.destroy = function () {
        if (out.destroyed) {
            return;
        }
        out.destroyed = true;
        if (child === null) {
            out.emit('close');
            return;
        }
        child.kill('SIGKILL');

        // What it did to the folder is over once the container is gone, and not before
        agent_shell([options.docker, 'rm', '--force', name]).then(() => out.emit('close'));
    };

    function asked(work) {
        if (child === null) {
            early.push(work);
            return;
        }
        work();
    }

    function fail(error) {
        if (out.destroyed) {
            return;
        }
        out.destroyed = true;
        out.emit('error', error);
    }

    function started() {
        if (out.destroyed) {
            return;
        }
        const argv = agent_box_argv(options, Object.assign({name}, box));
        child = child_process.spawn(argv[0], argv.slice(1), {stdio: ['pipe', 'pipe', 'pipe']});
        child.stdout.on('data', v => out.emit('data', v));
        child.stderr.on('data', v => said.push(v));

        // A command that ended before it read all it was sent: how it ended says why
        child.stdin.on('error', ignore);
        child.on('error', fail);
        child.on('close', function (code) {
            if (out.destroyed) {
                return;
            }
            if (code !== 0) {
                fail(new Error(reason_of(Buffer.concat(said).toString('utf8'), code)));
                return;
            }
            out.emit('end');
            out.destroyed = true;
            out.emit('close');
        });
        for (const work of early.splice(0)) {
            work();
        }
    }

    Promise.resolve((prepare === undefined) ? null : prepare()).then(() => agent_box_image(options)).then(started).catch(fail);
    return out;
}

// The first thing it said, docker's hint aside: tar names the file it could not take, and says after
// it that it is exiting; docker says its own errors as `docker: Error response from daemon: …`
function reason_of(text, code)
{
    const line = text.split('\n').map(v => v.trim()).find(v => (v !== '') && (RE_HINT.test(v) === false));
    return (line === undefined) ? `it ended with ${code}` : line;
}

module.exports = agent_box_stream;
