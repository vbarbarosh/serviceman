const docker_folder_argv = require('./docker_folder_argv');
const docker_shell = require('./docker_shell');

const LABEL_DIR = 'com.docker.compose.project.working_dir';

// Stops a docker service kept as a folder with the line a person would type there, `docker compose
// stop`, and answers as docker_shell does. compose reads the folder's file first, and stops nothing
// when it finds a fault in it: a new version sent with one could then be neither stopped nor taken
// back. What runs there is then found by the folder compose wrote on each container, and stopped by
// its id; a folder nothing runs in is stopped already.
async function docker_folder_stop(app, remote, service, seconds)
{
    const answer = await docker_shell(app, remote, docker_folder_argv(service, ['stop', '--timeout', String(seconds)]));
    if (answer.ok) {
        return answer;
    }
    const found = await docker_shell(app, remote, ['ps', '--quiet', '--filter', `label=${LABEL_DIR}=${service.cwd.replace(/\/+$/, '')}`]);
    if (found.ok === false) {
        return answer;
    }
    const ids = found.stdout.split('\n').map(v => v.trim()).filter(v => v !== '');
    return (ids.length === 0) ? found : await docker_shell(app, remote, ['stop', '--timeout', String(seconds), ...ids]);
}

module.exports = docker_folder_stop;
