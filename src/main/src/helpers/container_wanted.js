const docker_service_as_made = require('./docker_service_as_made');
const docker_spec_hash = require('./docker_spec_hash');
const path = require('path');
const secrets_of_service = require('./secrets_of_service');

// What the container of a service has to be for its start to keep it, for a serviceman that starts again to
// adopt it, and for its machine's door to wake it (container_fits): {spec} of a docker service, {spec,
// has_secrets, user, folder} of a program in an image.
//
//     service  as its container is made (docker_service_as_made)
function container_wanted(app, remote, service)
{
    const spec = docker_spec_hash(service);
    if (service.type === 'docker') {
        return {spec};
    }

    // Its folder as the agent finds it (agent_program_docker_start)
    const {services} = remote.state.resources;
    return {
        spec,
        has_secrets: (Object.keys(secrets_of_service(app, service)).length > 0),
        user: (service.user === '') ? null : service.user,
        folder: path.posix.resolve((services === undefined) ? '/' : services, (service.cwd === null) ? '.' : service.cwd),
    };
}

// The same from a service as its config has it; null when its container cannot be made now, a picked
// database server gone: its start says why
container_wanted.of = function (app, remote, given) {
    try {
        return container_wanted(app, remote, docker_service_as_made(app, remote, given).service);
    }
    catch {
        return null;
    }
};

module.exports = container_wanted;
