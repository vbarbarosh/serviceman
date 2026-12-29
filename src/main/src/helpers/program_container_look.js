const docker_container_name = require('./docker_container_name');
const docker_shell = require('./docker_shell');
const object_from_line = require('../../../helpers/object_from_line');
const remote_from_instance = require('./remote_from_instance');

// Whether a program that runs in an image ended on its way up. It is docker's to hold, so no agent
// says so (program_ended): docker is asked, and its end is told on its copy the same way, for the
// wait for its answer to be over.
async function program_container_look(app, service, instance)
{
    if ((service.type !== 'shell') || (service.image === null)) {
        return;
    }
    const answer = await docker_shell(app, remote_from_instance(app, service, instance), ['inspect', '--format', '{{json .State}}', docker_container_name(service, instance.slot)]);
    const state = answer.ok ? object_from_line(answer.stdout) : null;
    if ((state !== null) && (state.Running === false) && (instance.asked_to_stop === false)) {
        instance.exit = `code ${state.ExitCode}`;
        instance.ended_starting = instance.exit;
    }
}

module.exports = program_container_look;
