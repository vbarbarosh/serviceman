// The folder of a docker service kept as one, which holds its compose.yaml; null for any other.
// A program run in an image has a folder too, the one its lines run in, and shares the docker
// helpers with docker services: that folder is no compose project.
function service_compose_folder(service)
{
    return ((service.type === 'docker') && (service.cwd !== null)) ? service.cwd : null;
}

module.exports = service_compose_folder;
