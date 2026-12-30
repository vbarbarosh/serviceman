// Why a machine does not give an app its /dev/kvm, in words; '' where it does, and where nobody can
// say: a machine that never dialled in has said nothing yet.
//
//     remote   the machine as the status has it (view_from_remote)
function kvm_said(remote)
{
    const stands = kvm_said.stands(remote.machine);
    const name = remote.title || remote.name;
    if (stands === 'closed') {
        return `${name} keeps /dev/kvm closed: its page opens it, or says how`;
    }
    if (stands === 'none') {
        return `${name} has no /dev/kvm`;
    }
    return (stands === 'before') ? `the agent on ${name} is from before it gave one: it updates itself within a minute` : '';
}

// How it stands there: 'open' to apps, 'closed', 'none', 'before' for an agent too old to say, and
// null for a machine that never dialled in
kvm_said.stands = function (machine) {
    if ((machine === null) || (machine === undefined)) {
        return null;
    }
    if ((machine.devices === null) || (machine.devices === undefined)) {
        return 'before';
    }
    return machine.devices['/dev/kvm'] || 'none';
};

export default kvm_said;
