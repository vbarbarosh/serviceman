const INSIDE = '/app';
// root as `user` names it: by name or by number, with a group or without
const RE_ROOT = /^(root|0)(:|$)/;

// Who a container of ours runs as. A container that writes into a mounted folder as root
// leaves a folder its owner cannot empty, cannot reinstall into and cannot take away — one
// `docker run` and the folder is out of reach.
//
// `user` on the service names one the image has: `node:node` in a node image. Without it, the
// user running the agent is used by number, which needs nothing of the image at all.
//
// HOME comes with it, because a tool that wants somewhere to cache — npm above all — reaches
// for /root otherwise, and that is not this user's to write either.
//
// `engine` is what runs it (agent_engine_read), docker when it is not said.
function program_user(user, engine)
{
    if ((user !== null) && (user !== undefined) && (user !== '')) {
        return userns_argv_from_user(user, engine).concat(['--user', user, '--env', `HOME=${INSIDE}`]);
    }
    if (typeof process.getuid !== 'function') {
        return [];
    }
    const own = `${process.getuid()}:${process.getgid()}`;
    return userns_argv_from_user(own, engine).concat(['--user', own, '--env', `HOME=${INSIDE}`]);
}

// A rootless podman numbers a container's users apart from the machine's: its root is the user
// running the agent, and every other number owns nothing there, the mounted folder included.
// `keep-id` gives that user the same number inside as outside. A container that runs as root
// goes without it: its root is that user already, and what it writes stays theirs. Docker does
// not know the flag.
function userns_argv_from_user(user, engine)
{
    return ((engine !== undefined) && (engine.rootless === true) && (RE_ROOT.test(user) === false)) ? ['--userns=keep-id'] : [];
}

module.exports = program_user;
