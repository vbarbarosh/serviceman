const compose_port_container = require('../../../helpers/compose_port_container');
const docker_folder_argv = require('./docker_folder_argv');
const docker_shell = require('./docker_shell');

// Where a docker service kept as a folder answers: of the containers running there, as
// `docker compose ps` lists them, the one that publishes the service's port. Its name is kept
// on the instance, for its Shell, its page and the machine's door: compose names it, not
// serviceman.
//
//     {upstream, ports}
//     upstream  {host, port}, null when no container running there publishes the port
//     ports     what the folder publishes, as compose_port_container says it
async function docker_folder_upstream(app, remote, service, slot)
{
    const answer = await docker_shell(app, remote, docker_folder_argv(service, ['ps', '--format', 'json']));
    const found = (answer.ok === false) ? {container: null, upstream: null, ports: []} : compose_port_container(answer.stdout, service.port);
    const instance = service.state.instances.find(v => v.slot === slot);
    if (instance !== undefined) {
        instance.container = found.container;
    }
    return {upstream: found.upstream, ports: found.ports};
}

module.exports = docker_folder_upstream;
