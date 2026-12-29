const compose_project_elsewhere = require('./compose_project_elsewhere');
const remote_candidates = require('./remote_candidates');
const remote_disk = require('./remote_disk');
const services_using = require('./services_using');

// What still needs what a move left on a machine, in words, or '' for nothing. A delete there would
// take it from the service itself, put back on that machine by hand; from another one; from a mount
// that shows it on a third; and it would go on into whatever is mounted in it, another machine's
// files.
//
//     left     as service_moves keeps it: compose, the folder it is taken down in by compose, null for
//              none, and project, its name
//     things   what of it would be deleted: [{path or volume}]
async function service_move_used(app, service, remote, left, things)
{
    if (remote_candidates(app, service).includes(remote)) {
        return `${service.name} runs on ${remote.name}, from what is there`;
    }
    const paths = things.map(v => v.path).filter(v => v !== undefined);
    const [other] = services_using(app, service, remote, {paths, volumes: things.map(v => v.volume).filter(v => v !== undefined)});
    if (other !== undefined) {
        return `${other.name} runs in ${other.at} on ${remote.name}: move it, or remove it, before that is deleted`;
    }
    const shown = app.config.mounts.find(v => (v.from.remote === remote.name) && paths.some(vv => (v.from.path === vv) || v.from.path.startsWith(`${vv}/`)));
    if (shown !== undefined) {
        return `the mount ${shown.label} shows ${shown.from.path}: take that mount off before it is deleted`;
    }
    const elsewhere = ((left.compose === null) || (left.project === undefined)) ? '' : await compose_project_elsewhere(app, remote, left.project, left.compose);
    if (elsewhere !== '') {
        return `another compose project named ${left.project} is on ${remote.name}, in ${elsewhere}, and docker compose down would end it too: delete what ${service.name} left there by hand`;
    }
    for (const full of paths) {
        const [mounted] = await remote_disk(app, remote).mounts(full);
        if (mounted !== undefined) {
            return `${mounted.path} on ${remote.name} has something mounted on it (${mounted.type}), and a delete would go into that: take it off first`;
        }
    }
    return '';
}

module.exports = service_move_used;
