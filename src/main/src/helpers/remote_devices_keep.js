const doors_tell = require('./doors_tell');

// What of a machine a program can be given, as the machine says it now, with a beat or asked, kept
// with what else it is. Where its video card is another than it was, its door is told at once: it
// wakes a program by itself, and only in the container that would be made of it now (doors_table).
//
//     said  {devices, gpu_nodes, nvidia_lacks}, as its agent says them (agent_resources)
function remote_devices_keep(app, remote, said)
{
    const {resources} = remote.state;
    const is_other = (JSON.stringify(said.gpu_nodes) !== JSON.stringify(resources.gpu_nodes));
    resources.devices = said.devices;
    resources.gpu_nodes = said.gpu_nodes;
    resources.nvidia_lacks = said.nvidia_lacks;
    if (is_other) {
        doors_tell(app);
    }
}

module.exports = remote_devices_keep;
