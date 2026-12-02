const docker_folder_argv = require('./docker_folder_argv');
const docker_shell = require('./docker_shell');
const docker_upstream = require('./docker_upstream');
const log_event = require('./log_event');
const service_said = require('./service_said');

// Starts a docker service kept as a folder on its machine with the line a person would type in
// that folder, `docker compose up -d`: it makes the container, starts the one already there, or
// makes it again when compose.yaml changed. The container is the one compose.yaml names
// serviceman-<name>, the name serviceman's logs, Shell and the machine's door look for.
async function docker_folder_start(app, remote, service)
{
    log_event(app, 'docker_compose_up', {service: service.name, cwd: service.cwd, remote: remote.name});
    service_said(app, {service: service.name, text: `docker compose up -d in ${service.cwd}`});
    const answer = await docker_shell(app, remote, docker_folder_argv(service, ['up', '-d']), service.name);
    if (answer.ok === false) {
        throw new Error(`docker compose up -d in ${service.cwd} failed: ${answer.stderr.trim()}`);
    }
    const out = await docker_upstream(app, remote, service, 1);
    if (out === null) {
        throw new Error(`compose.yaml in ${service.cwd} makes no container serviceman-${service.name} publishing port ${service.port}: its service needs container_name: serviceman-${service.name} and ports: 127.0.0.1::${service.port}`);
    }
    return out;
}

module.exports = docker_folder_start;
