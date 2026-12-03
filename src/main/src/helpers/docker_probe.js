const docker_container_name = require('./docker_container_name');
const docker_folder_upstream = require('./docker_folder_upstream');
const docker_inspect = require('./docker_inspect');
const docker_spec_hash = require('./docker_spec_hash');
const docker_upstream = require('./docker_upstream');
const service_compose_folder = require('./service_compose_folder');

// Adopts a container that is already running — after a serviceman restart, nothing is stopped twice.
// A container of another definition is not adopted; the next start replaces it. A folder's is
// the one running there that publishes the port, made by whoever ran compose there, serviceman
// or a person: it carries no definition of serviceman's, and `docker compose up -d` at its
// next start is what brings it up to its compose file.
async function docker_probe(app, remote, service, slot)
{
    if (service_compose_folder(service) !== null) {
        return (await docker_folder_upstream(app, remote, service, slot)).upstream;
    }
    const found = await docker_inspect(app, remote, docker_container_name(service, slot));
    if (found.running === false) {
        return null;
    }
    if (found.spec !== docker_spec_hash(service)) {
        return null;
    }
    return await docker_upstream(app, remote, service, slot);
}

module.exports = docker_probe;
