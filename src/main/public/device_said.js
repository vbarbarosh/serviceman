// Why a machine does not give an app a device of its own, in words; '' where it does, and where nobody
// can say: a machine that never dialled in has said nothing yet. Without a /dev/kvm the app does not
// start there; without a video card it does, and computes on the processor.
//
//     remote   the machine as the status has it (view_from_remote)
//     device   '/dev/kvm', or 'gpu', its video card
function device_said(remote, device)
{
    const stands = device_said.stands(remote.machine, device);
    const name = remote.title || remote.name;
    if (stands === 'closed') {
        return `${name} keeps ${(device === 'gpu') ? 'its video card' : device} closed: its page opens it, or says how`;
    }
    if (stands === 'none') {
        return (device === 'gpu') ? `${name} has no video card for an app: it computes on the processor there` : `${name} has no ${device}`;
    }
    return (stands === 'before') ? `the agent on ${name} is from before it gave one: it updates itself within a minute` : '';
}

// How it stands there: 'open' to apps, 'closed', 'none', 'before' for an agent too old to say, and
// null for a machine that never dialled in. An agent leaves out a /dev/kvm its machine has not, and
// always says how the video card stands
device_said.stands = function (machine, device) {
    if ((machine === null) || (machine === undefined)) {
        return null;
    }
    if ((machine.devices === null) || (machine.devices === undefined)) {
        return 'before';
    }
    return machine.devices[device] || ((device === 'gpu') ? 'before' : 'none');
};

export default device_said;
