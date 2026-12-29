const disk_look = require('./disk_look');
const docker_read = require('./docker_read');
const remote_disk = require('./remote_disk');

// Whether something stands already where a thing of a move is to go: a docker volume of that name, a
// file, or a folder that is not empty. Asked as the move is planned, and again before each thing is
// copied: whatever a move brought is taken away when it is given up, and with it would go what a
// person put there in between.
//
//     thing   {kind, to}, as service_move_plan has it
async function service_move_taken(app, remote, thing)
{
    if (thing.kind === 'volume') {
        try {
            await docker_read(app, remote, ['volume', 'inspect', '--format', '{{.Name}}', thing.to]);
            return true;
        }
        catch (error) {
            if (/no such volume/i.test(error.message)) {
                return false;
            }
            throw error;
        }
    }
    const disk = remote_disk(app, remote);
    const found = await disk_look(disk, thing.to);
    if (found === null) {
        return false;
    }
    return (found.kind !== 'dir') || ((await disk.list(thing.to)).items.length > 0);
}

module.exports = service_move_taken;
