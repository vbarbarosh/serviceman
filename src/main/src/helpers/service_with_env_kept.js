const remote_can = require('./remote_can');
const service_env_kept = require('./service_env_kept');

// A program as a machine is asked to run it, with the variables kept for it (service_env_kept): each
// goes over the one its config has under that name. A service that has none is given back as it is.
//
// In an image they stay apart from the rest, in env_kept: the machine hands them to docker in a file
// of their own (agent_env_file), where the others are on docker's line, which every process there can
// read. On the machine itself they are in env with the others: a program is given its environment by
// no line.
//
//     env_kept   {NAME: value}, by name; not there at all when it would be empty
function service_with_env_kept(app, remote, service)
{
    const kept = (service.type === 'shell') ? service_env_kept(app, service.name) : null;
    if (kept === null) {
        return service;
    }
    const env = Object.fromEntries(Object.entries(service.env).filter(v => (Object.hasOwn(kept, v[0]) === false)));
    const env_kept = Object.fromEntries(Object.entries(kept).filter(v => (v[1] !== null)));
    if (service.image === null) {
        return Object.assign({}, service, {env: Object.assign(env, env_kept)});
    }
    if (Object.keys(env_kept).length === 0) {
        return Object.assign({}, service, {env});
    }
    if (remote_can(remote, 'program_env_file') === false) {
        throw new Error(`the agent on ${remote.name} is from before the variables kept for an app — its page says how it updates`);
    }
    return Object.assign({}, service, {env, env_kept});
}

module.exports = service_with_env_kept;
