const container_from_inspect = require('../../../helpers/container_from_inspect');
const docker_shell = require('./docker_shell');

// What docker knows about the container right now; a missing container is a normal answer
async function docker_inspect(app, remote, container_name)
{
    const answer = await docker_shell(app, remote, ['inspect', '--format', container_from_inspect.FORMAT, container_name]);
    if (answer.ok === false) {
        return {exists: false, running: false, image: null, label: null, spec: null, image_id: null, user: null, has_secrets: false, folder: null};
    }
    return container_from_inspect(answer.stdout);
}

module.exports = docker_inspect;
