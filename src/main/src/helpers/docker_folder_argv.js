const path = require('path');

// A docker compose command for a service kept as a folder, without the docker binary itself:
// `-f <folder>/compose.yaml` makes the folder the project, which is what `docker compose`
// typed in that folder does — the same project name, the same `env` file beside it
function docker_folder_argv(service, argv)
{
    return ['compose', '-f', path.posix.join(service.cwd, 'compose.yaml')].concat(argv);
}

module.exports = docker_folder_argv;
