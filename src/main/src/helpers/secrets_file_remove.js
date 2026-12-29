const log_event = require('./log_event');
const path = require('path');
const remote_disk = require('./remote_disk');

// The file an earlier start put a program's secrets in, on its machine (secrets_deliver), taken away
// now that it has none. Never while a container has it mounted: docker makes a folder where it finds
// that file missing, and the container starts no more. One that cannot be taken away is a line in the
// log, and does not keep the program down.
async function secrets_file_remove(app, remote, service)
{
    const name = `${service.name}.tsv`;
    try {
        const folder = path.posix.join(remote.state.resources.dir, 'secrets');

        // Asked as its own root, a folder nobody has made yet is an empty one
        const disk = remote_disk(app, remote, {root: [folder]});
        const {items} = await disk.list(folder);
        if (items.some(v => (v.name === name))) {
            await disk.remove(path.posix.join(folder, name));
        }
    }
    catch (error) {
        log_event(app, 'secrets_file_remove_error', {service: service.name, remote: remote.name, reason: error.message});
    }
}

module.exports = secrets_file_remove;
