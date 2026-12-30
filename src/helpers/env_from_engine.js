// The env of a command of the machine's container engine: `env`, with the folder podman finds what
// carries a container's network in first on the PATH, each with a limit (agent_podman_helpers_write).
// `engine` is what runs the command (agent_engine_read): docker's network is its daemon's, and a line
// that runs on the machine itself has no engine, so either gets `env` as it is.
function env_from_engine(engine, env)
{
    if ((engine === undefined) || (engine.helpers === undefined) || (engine.helpers === null)) {
        return env;
    }
    return Object.assign({}, env, {PATH: `${engine.helpers}:${env.PATH}`});
}

module.exports = env_from_engine;
