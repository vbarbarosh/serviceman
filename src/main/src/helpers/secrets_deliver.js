const remote_call = require('./remote_call');
const secrets_file_remove = require('./secrets_file_remove');
const secrets_of_service = require('./secrets_of_service');

// Puts the secrets a service may see on the machine that runs it, and answers with where they
// landed there. A service that names none gets nothing at all — no file, no command, nothing
// to read — which is the only way to be sure it read nothing. The file of one that had some goes: here
// where it runs on the machine itself, and once no container has it mounted where it runs in an image
// (program_docker_start).
async function secrets_deliver(app, remote, service)
{
    const secrets = secrets_of_service(app, service);
    if (Object.keys(secrets).length === 0) {
        if (service.image === null) {
            await secrets_file_remove(app, remote, service);
        }
        return null;
    }
    return await remote_call(app, remote, 'secrets_put', {service: service.name, secrets});
}

module.exports = secrets_deliver;
