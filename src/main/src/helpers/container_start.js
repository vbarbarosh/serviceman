const docker_shell = require('./docker_shell');

// Starts a container that is there by its machine's own command, `docker start <name>`, as a person
// would, and throws with what the command said. Not by the Engine API: podman's is a service of
// systemd's, out of reach of what the agent sets for its own commands. A container started there gets
// a network with no limit, and on a network of several containers so do all the others.
async function container_start(app, remote, container)
{
    const started = await docker_shell(app, remote, ['start', container]);
    if (started.ok === false) {
        throw new Error(`docker start failed: ${started.stderr}`);
    }
}

module.exports = container_start;
