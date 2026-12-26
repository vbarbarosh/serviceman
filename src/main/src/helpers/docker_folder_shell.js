const docker_folder_argv = require('./docker_folder_argv');
const docker_shell = require('./docker_shell');

// What docker answers of compose's first flag when its Compose plugin is not installed
const NO_COMPOSE = 'unknown flag: --project-directory';

// One docker compose command for a service kept as a folder, answered as docker_shell answers.
// Ubuntu's docker.io comes without Compose: docker then takes compose's flag for one of its own,
// and none of its lines says what is missing. The reason stands in their place, on the service's
// page and for a visitor.
async function docker_folder_shell(app, remote, service, argv, said)
{
    const answer = await docker_shell(app, remote, docker_folder_argv(service, argv), said);
    if ((answer.ok === false) && answer.stderr.includes(NO_COMPOSE)) {
        service.state.said = [];
        throw new Error(`Docker on ${remote.name} has no Compose, which ${service.name} is run with. On Ubuntu: apt-get install docker-compose-v2; where its Docker is from docker.com: docker-compose-plugin`);
    }
    return answer;
}

module.exports = docker_folder_shell;
