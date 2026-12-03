// A docker compose command for a service kept as a folder, without the docker binary itself:
// `--project-directory <folder>` is the folder as `docker compose` typed in it takes it — the
// file compose finds there (compose.yaml, compose.yml, docker-compose.yml), the project named
// after the folder, the env files beside it
function docker_folder_argv(service, argv)
{
    return ['compose', '--project-directory', service.cwd].concat(argv);
}

module.exports = docker_folder_argv;
