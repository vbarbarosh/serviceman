const docker_spec_hash = require('./docker_spec_hash');
const path = require('path');

// The agent's own user, as it names it: by number (program_user)
const RE_USER_OWN = /^\d+:\d+$/;

// Whether the container found on a machine is what the definition of a program makes there now. Most of
// that is in the container's label, the hash of the definition (docker_spec_hash). Three things are
// not: the folder it runs in, who it runs as, and whether its secrets are mounted, which they are from
// the first one to the last. Those are read off the container itself: in the hash they would make
// every container there is an old one.
//
//     service       the program as its container is made (docker_service_as_made)
//     found         what docker_inspect says of the container
//     has_secrets   whether the program has any
function program_container_fits(remote, service, found, has_secrets)
{
    return (found.spec === docker_spec_hash(service))
        && (found.has_secrets === has_secrets)
        && runs_as(service, found.user)
        && runs_in(remote, service, found.folder);
}

function runs_as(service, user)
{
    if ((service.user === null) || (service.user === '')) {
        return RE_USER_OWN.test(user);
    }
    return user === service.user;
}

// The folder as the agent finds it (agent_program_docker_start). An engine whose containers run in a
// machine of its own may say it with the way there before it
function runs_in(remote, service, folder)
{
    const {services} = remote.state.resources;
    const wanted = path.posix.resolve((services === undefined) ? '/' : services, (service.cwd === null) ? '.' : service.cwd);
    return (folder !== null) && folder.endsWith(wanted);
}

module.exports = program_container_fits;
