const docker_container_name = require('./docker_container_name');
const docker_folder_argv = require('./docker_folder_argv');
const docker_lines_in_order = require('./docker_lines_in_order');
const docker_shell = require('./docker_shell');
const remote_call = require('./remote_call');
const remote_from_instance = require('./remote_from_instance');
const service_compose_folder = require('./service_compose_folder');
const service_env_kept = require('./service_env_kept');
const text_mask = require('../../../helpers/text_mask');

// The last lines the service itself wrote, for the page somebody is waiting on. A program's
// output is kept by the agent that holds it; a container's belongs to docker. Both are asked for.
// The variables kept for it are *** in them, whatever it prints of them (text_mask).
//
//     since_ms   left out, or how long ago the oldest line may be: a container started again still
//                holds what it wrote in its runs before, where a program's output is its last run's
async function service_tail(app, service, instance, lines, since_ms)
{
    const values = Object.values(service_env_kept(app, service.name) || {}).filter(v => (v !== null));
    const text = text_mask(await tail_text(app, service, instance, lines, since_ms), values);
    const kept = [];
    for (const line of text.split('\n')) {
        if (line.trim() !== '') {
            kept.push(line);
        }
    }
    return kept.slice(-lines);
}

async function tail_text(app, service, instance, lines, since_ms)
{
    if ((service.type === 'shell') && (service.image === null)) {
        const answer = await remote_call(app, remote_from_instance(app, service, instance), 'program_logs', {name: service.name, slot: instance.slot});
        return answer.text;
    }
    if ((service.type !== 'shell') && (service.type !== 'docker')) {
        return '';
    }
    const asked = ['logs', '--tail', String(lines)].concat((since_ms === undefined) ? [] : ['--since', `${since_ms}ms`]);

    // A folder's are its containers' together, as `docker compose logs` there gives them
    const alone = (service_compose_folder(service) === null);
    const argv = alone ? asked.concat(['--timestamps', docker_container_name(service, instance.slot)]) : docker_folder_argv(service, asked);
    const answer = await docker_shell(app, remote_from_instance(app, service, instance), argv);
    if (answer.ok === false) {
        return '';
    }
    return alone ? docker_lines_in_order(answer).join('\n') : `${answer.stdout}\n${answer.stderr}`;
}

module.exports = service_tail;
