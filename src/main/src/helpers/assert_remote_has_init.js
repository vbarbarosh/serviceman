const remote_call = require('./remote_call');

// Throws, with what to do about it, where a machine's podman has no init to give a container:
// catatonit, a package of its own. A program in an image is always made with one
// (program_docker_argv), so none could be started there, and that is said before its image is
// fetched and its folder set up. Made without one it would run, and every stop of it would wait
// its whole time and end in a kill.
//
// The machine said so in its hello, and is asked again here: it may have been installed since.
async function assert_remote_has_init(app, remote)
{
    const engine = remote.state.resources.engine;
    if ((engine === undefined) || (engine === null) || (engine.init !== false)) {
        return;
    }
    const now = (await remote_call(app, remote, 'resources')).engine;
    if ((now !== undefined) && (now !== null) && (now.init === false)) {
        throw new Error(`podman on ${remote.name} has no catatonit, which it runs a program under so that a stop reaches it. Install it there, sudo apt install catatonit, and start the service again`);
    }
    remote.state.resources.engine = now;
}

module.exports = assert_remote_has_init;
