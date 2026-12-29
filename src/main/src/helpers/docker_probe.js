const docker_container_name = require('./docker_container_name');
const docker_folder_upstream = require('./docker_folder_upstream');
const docker_inspect = require('./docker_inspect');
const docker_service_as_made = require('./docker_service_as_made');
const docker_spec_hash = require('./docker_spec_hash');
const docker_upstream = require('./docker_upstream');
const program_container_fits = require('./program_container_fits');
const secrets_of_service = require('./secrets_of_service');
const service_compose_folder = require('./service_compose_folder');

// Adopts a container that is already running — after a serviceman restart, nothing is stopped twice.
// A container of another definition is not adopted; the next start replaces it. Its definition
// is the service as its start made it, with the databases and folders it picked; when it cannot
// be made now, a picked database server gone, it is not adopted, and its start says why. A
// folder's is the one running there that publishes the port, made by whoever ran compose there,
// serviceman or a person: it carries no definition of serviceman's, and `docker compose up -d`
// at its next start is what brings it up to its compose file.
async function docker_probe(app, remote, service, slot)
{
    if (service_compose_folder(service) !== null) {
        return (await docker_folder_upstream(app, remote, service, slot)).upstream;
    }
    const found = await docker_inspect(app, remote, docker_container_name(service, slot));
    if (found.running === false) {
        return null;
    }
    const made = await docker_service_as_made(app, remote, service).catch(() => null);
    if ((made === null) || (fits(app, remote, made.service, found) === false)) {
        return null;
    }
    return await docker_upstream(app, remote, service, slot);
}

function fits(app, remote, service, found)
{
    if (service.type === 'docker') {
        return found.spec === docker_spec_hash(service);
    }
    return program_container_fits(remote, service, found, (Object.keys(secrets_of_service(app, service)).length > 0));
}

module.exports = docker_probe;
