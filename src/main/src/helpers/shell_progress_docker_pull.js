const docker_pull_progress = require('./docker_pull_progress');
const docker_shell = require('./docker_shell');
const log_event = require('./log_event');
const service_copy_start = require('./service_copy_start');
const service_moves = require('./service_moves');

// `docker pull` for a service, run where that service runs, with the download turned into
// something a person can read: one sentence with a percentage, kept fresh while it downloads.
//
// The lines docker prints reach `service_said` from both ends — this host runs the command
// itself, a machine with an agent sends its output down the link — so the reading of them is
// hung on the service, not on this call. What arrives while `state.pull` is set is counted;
// what it recognises never reaches the page as text, because four hundred layer lines are not
// a status, they are a wall.
//
// An image fetched for a move comes down on another machine than the service's own: how far it is
// shows in the move's note alone, and the service stands as it did. It comes down to its end even
// where a person ends the move, and the same move begun again meanwhile waits for the same download.
async function shell_progress_docker_pull(app, remote, service, image = service.image)
{
    const is_for_move = (service_moves(app).going[service.name] !== undefined);
    const last = service.state.pull;
    if (is_for_move && (last !== null) && last.is_for_move && (last.remote === remote.name) && (last.image === image)) {
        service.state.copy = last.copy;
        return await last.answer;
    }
    const pull = Object.assign(docker_pull_progress(image), {image, remote: remote.name, is_for_move});
    pull.answer = pull_run(app, remote, service, pull);
    return await pull.answer;
}

async function pull_run(app, remote, service, pull)
{
    const {image} = pull;
    service.state.pull = pull;
    service.state.progress = null;
    service.state.progress_text = null;
    const copy_stop = service_copy_start(service, {title: `Pulling ${image} to ${remote.name}`, unit: 'layer', files: null, files_done: 0, bytes: null, bytes_done: 0, ratio: 0, now: null});
    pull.copy = service.state.copy;
    try {
        const answer = await docker_shell(app, remote, ['pull', image], service.name, true);
        if ((answer.ok === false) && no_pty(answer)) {
            // The machine has no `script`. The pull still works; it just cannot say how far
            // it is, because docker keeps that for a terminal.
            log_event(app, 'docker_pull_no_pty', {service: service.name, remote: remote.name, then: 'the download runs without a progress meter'});
            return await docker_shell(app, remote, ['pull', image], service.name);
        }
        return answer;
    }
    finally {
        copy_stop();

        // One of a move that was ended may outlast it, and another image have begun meanwhile
        if (service.state.pull === pull) {
            service.state.pull = null;
            service.state.progress = null;
            service.state.progress_text = null;
        }
    }
}

// `script` is util-linux, and a machine may not have it. Nothing else about a failed pull
// looks like this, so the fallback is not tried for a pull that failed on its own merits.
function no_pty(answer)
{
    return /script: not found|script: command not found|ENOENT/.test(`${answer.stderr} ${answer.stdout}`);
}

module.exports = shell_progress_docker_pull;
