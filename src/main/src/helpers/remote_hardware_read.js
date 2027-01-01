const remote_call = require('./remote_call');

// How long a machine has to answer: it reads its files in a moment, and NVIDIA's own program may take a few
// seconds
const READ_TIMEOUT_MS = 15000;

// A machine's hardware, read by its agent, and kept in its state, to be shown while it is away. Throws what
// the machine answered, or that it did not.
//
//     await remote_hardware_read(app, remote)   // {cpu, memory, gpus, board, disks, …}, as agent_hardware says
async function remote_hardware_read(app, remote)
{
    const answer = await remote_call(app, remote, 'hardware', {}, READ_TIMEOUT_MS);
    remote.state.hardware = answer;
    return answer;
}

module.exports = remote_hardware_read;
