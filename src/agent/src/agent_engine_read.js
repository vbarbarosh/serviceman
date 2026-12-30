const agent_podman_helpers_write = require('./agent_podman_helpers_write');
const agent_shell = require('./agent_shell');
const os = require('os');

// What podman says of itself, under any name: the package podman-docker puts it there as `docker`
const RE_PODMAN = /^podman version (\S+)/;
// Why podman makes no container with `--init`, whatever its version: "lookup init binary: …"
const RE_NO_INIT = /init binary/;
const INIT_ASK = 'serviceman-init-ask';

// The container engine of this machine: docker, or podman, which takes docker's own lines but for
// the few places that ask here. Where the agent was given no command (`options.docker_default`)
// it is docker's, or podman's on a machine that has podman and no docker, and `options.docker`
// is that from then on.
//
//     {command, name, version, rootless, socket, init, helpers}
//     name       'docker' or 'podman'
//
// The rest is podman's, null for docker, and null while podman does not say:
//
//     version    '4.9.3'; docker's daemon says its own (agent_resources)
//     rootless   its containers are this user's, not root's
//     socket     where its API answers, once somebody turned it on
//     init       whether it can give a container an init as pid 1: podman runs catatonit as one,
//                a package of its own
//     helpers    the folder it finds what carries a container's network in first, each with a limit
//                (agent_podman_helpers_write); env_from_engine puts it on the PATH
//
// Asked once, for the life of the agent: a docker installed beside a podman takes nothing over
// while podman's containers run. An engine that is not there, or a podman that cannot start a
// program yet, is asked again each time.
function agent_engine_read(options)
{
    if (options.engine === undefined) {
        options.engine = engine_ask(options).then(function (engine) {
            if ((engine === null) || ((engine.name === 'podman') && (engine.init !== true))) {
                options.engine = undefined;
            }
            return (engine === null) ? engine_from_docker(options.docker) : engine;
        });
    }
    return options.engine;
}

async function engine_ask(options)
{
    let podman = null;

    const commands = (options.docker_default === true) ? ['docker', 'podman'] : [options.docker];
    for (const command of commands) {
        const said = await agent_shell([command, '--version']);
        if (said.ok === false) {
            continue;
        }
        const found = RE_PODMAN.exec(said.stdout);
        if (found === null) {
            options.docker = command;
            return engine_from_docker(command);
        }
        podman = {command, version: found[1]};
    }
    if (podman === null) {
        return null;
    }
    options.docker = podman.command;
    return await podman_ask(podman.command, podman.version);
}

function engine_from_docker(command)
{
    return {command, name: 'docker', version: null, rootless: null, socket: null, init: null, helpers: null};
}

async function podman_ask(command, version)
{
    const out = {command, name: 'podman', version, rootless: null, socket: null, init: null, helpers: agent_podman_helpers_write()};
    const info = await agent_shell([command, 'info', '--format', '{{.Host.Security.Rootless}} {{.Host.RemoteSocket.Path}}']);
    if (info.ok === false) {
        return out;
    }
    const at = info.stdout.indexOf(' ');
    out.rootless = (info.stdout.slice(0, at) === 'true');
    out.socket = info.stdout.slice(at + 1).replace(/^unix:\/\//, '');

    // Where podman looks for its init depends on its version and its settings, so podman is asked:
    // a container made with one and taken away again. It is never started, so its root is any
    // folder that is there, and no image is needed.
    const made = await agent_shell([command, 'create', '--init', '--replace', '--name', INIT_ASK, '--rootfs', os.tmpdir(), 'true']);
    if (made.ok) {
        await agent_shell([command, 'rm', '--force', INIT_ASK]);
        out.init = true;
    }
    else if (RE_NO_INIT.test(made.stderr)) {
        out.init = false;
    }
    return out;
}

module.exports = agent_engine_read;
