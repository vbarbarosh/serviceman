const docker_folder_argv = require('./docker_folder_argv');
const docker_folder_databases_put = require('./docker_folder_databases_put');
const docker_folder_upstream = require('./docker_folder_upstream');
const docker_shell = require('./docker_shell');
const log_event = require('./log_event');
const service_said = require('./service_said');

// Starts a docker service kept as a folder on its machine with the line a person would type in
// that folder, `docker compose up -d`: it makes the containers, starts the ones already there,
// or makes them again when the compose file changed. The folder is taken as it is but for the
// databases picked in its Data tab, written into it first: visitors reach the container that
// publishes the service's port, whatever compose named it.
async function docker_folder_start(app, remote, service, slot)
{
    await docker_folder_databases_put(app, remote, service);
    log_event(app, 'docker_compose_up', {service: service.name, cwd: service.cwd, remote: remote.name});
    service_said(app, {service: service.name, text: `docker compose up -d in ${service.cwd}`});
    const answer = await docker_shell(app, remote, docker_folder_argv(service, ['up', '-d']), service.name);
    if (answer.ok === false) {
        throw new Error(`docker compose up -d in ${service.cwd} failed: ${answer.stderr.trim()}`);
    }
    const found = await docker_folder_upstream(app, remote, service, slot);
    if (found.upstream === null) {
        const published = (found.ports.length === 0) ? 'it publishes no port' : `it publishes ${found.ports.join(', ')}`;
        throw new Error(`docker compose in ${service.cwd} runs no container that publishes port ${service.port}: ${published}`);
    }
    return found.upstream;
}

module.exports = docker_folder_start;
