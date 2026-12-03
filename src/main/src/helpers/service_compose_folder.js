// The folder of a docker service kept as one, which holds its compose file; null for any other.
// A program run in an image has a folder too, the one its lines run in, and shares the docker
// helpers with docker services: that folder is no compose project. Asked of an entry as the
// config file has it, too, where a service with no folder has no cwd at all.
function service_compose_folder(service)
{
    return ((service.type === 'docker') && (typeof service.cwd === 'string')) ? service.cwd : null;
}

module.exports = service_compose_folder;
