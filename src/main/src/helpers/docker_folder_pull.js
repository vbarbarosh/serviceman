const docker_folder_argv = require('./docker_folder_argv');
const docker_folder_shell = require('./docker_folder_shell');
const docker_inspect = require('./docker_inspect');
const docker_shell = require('./docker_shell');
const format_seconds = require('../../../helpers/format_seconds');
const log_event = require('./log_event');
const reason_from_answer = require('../../../helpers/reason_from_answer');
const remote_from_instance = require('./remote_from_instance');
const remote_reserve = require('./remote_reserve');
const service_ensure_running = require('./service_ensure_running');
const service_phase = require('./service_phase');
const service_said = require('./service_said');
const service_stop = require('./service_stop');

// Pull again for a docker service kept as a folder, the lines a person types there:
// `docker compose pull` fetches every image its compose file names, and `docker compose up -d`
// makes again each container made from an older one. A running service is stopped and started
// again for it, as one made from an image is, so its address is found again where the new
// container publishes it; an asleep one is left asleep, and the next visit's up -d makes it from
// what came down. A pull after which no container is behind stops nothing.
//
//     {cwd, remote, made, behind, remade}
//     made    how many containers compose had made there, running or not
//     behind  one of them was made from an older image than its name stands for now
//     remade  one was, and the service, running, was made again from the new one
async function docker_folder_pull(app, service)
{
    const instance = service.state.instances[0];
    const remote = (instance.remote === null) ? remote_reserve(app, service, instance, []) : remote_from_instance(app, service, instance);
    const time0 = Date.now();
    const running = (service_phase(service) === 'running');
    log_event(app, 'service_pull_begin', {service: service.name, cwd: service.cwd, remote: remote.name});
    service.state.doing = 'docker compose pull';
    service.state.said = [];
    try {
        service_said(app, {service: service.name, text: `docker compose pull in ${service.cwd}`});
        const pulled = await docker_folder_shell(app, remote, service, ['pull'], service.name);
        if (pulled.ok === false) {
            const reason = reason_from_answer(pulled);
            throw new Error(`docker compose pull in ${service.cwd} failed: ${(reason === null) ? `docker ended with ${pulled.code}` : reason}`);
        }
        const {made, behind} = await containers_behind(app, remote, service);
        if (behind && running) {
            await service_stop(app, service, 'a newer image came down');
            await service_ensure_running(app, service);
        }
        log_event(app, 'service_pull_end_ok', {service: service.name, cwd: service.cwd, remote: remote.name, made, behind, took: format_seconds(Date.now() - time0)});
        service_said(app, {service: service.name, text: pull_text(made, behind, running)});
        return {cwd: service.cwd, remote: remote.name, made, behind, remade: behind && running};
    }
    catch (error) {
        service.state.last_error = error.message;
        log_event(app, 'service_pull_end_error', {service: service.name, cwd: service.cwd, remote: remote.name, reason: error.message, took: format_seconds(Date.now() - time0)});
        throw error;
    }
    finally {
        service.state.doing = null;
    }
}

// The containers of the folder, running or not, as `docker compose ps --all --quiet` lists
// them, and whether one was made from another image than its name stands for now, as each
// container says it itself
//
//     {made, behind}
async function containers_behind(app, remote, service)
{
    const listed = await docker_shell(app, remote, docker_folder_argv(service, ['ps', '--all', '--quiet']));
    const ids = listed.ok ? listed.stdout.split('\n').map(v => v.trim()).filter(v => v !== '') : [];
    for (const id of ids) {
        const found = await docker_inspect(app, remote, id);
        if (found.exists && (found.image !== null) && (found.image_id !== null)) {
            const now = await docker_shell(app, remote, ['image', 'inspect', '--format', '{{.Id}}', found.image]);
            if (now.ok && (now.stdout.trim() !== found.image_id)) {
                return {made: ids.length, behind: true};
            }
        }
    }
    return {made: ids.length, behind: false};
}

function pull_text(made, behind, running)
{
    if (made === 0) {
        return 'the images are here: the first docker compose up -d makes it from them';
    }
    if (behind && running) {
        return 'a newer image came down: docker compose up -d made it again, and it is running';
    }
    if (behind) {
        return 'a newer image came down: the next docker compose up -d makes it from it';
    }
    return 'every container there is made from the newest image';
}

module.exports = docker_folder_pull;
