import device_said from './device_said.js';
import nvidia_said from './nvidia_said.js';

const LABELS = {'/dev/kvm': 'Virtualization', gpu: 'Video card'};

// What AMD's ROCm computes through, beside a card
const KFD = '/dev/kfd';

// How a device of a machine stands for its apps, as a fact of its Machine card: {label, value, more,
// closed, parts, nvidia}. `closed` has its nodes closed to apps, `parts` the same as `value`, each with
// its nodes. An NVIDIA card is none of these nodes: `nvidia` has it (nvidia_said), null for none, and it is
// the `value` where it is alone, the `more` beside another. null for a machine that runs no containers, and
// for an agent too old to say.
//
//     machine    the machine as the status has it (view.machine)
//     device     '/dev/kvm', or 'gpu', the video card
function device_fact_of(machine, device)
{
    const stands = device_said.stands(machine, device);
    if ((['open', 'closed', 'none'].includes(stands) === false) || (machine.docker === null)) {
        return null;
    }
    if (stands === 'none') {
        return {label: LABELS[device], value: (device === 'gpu') ? 'none here to give an app' : `no ${device} here to give an app`, more: [], closed: [], parts: [], nvidia: null};
    }

    // The nodes it is made of, and how each stands: {'/dev/dri/renderD128': 'open'}
    const nodes = (device === 'gpu') ? (machine.gpu_nodes || {}) : {[device]: stands};
    const names = Object.keys(nodes).filter(v => (v !== nvidia_said.NVIDIA));
    const closed = names.filter(v => (nodes[v] !== 'open'));

    // Those open, then those closed. ROCm's alone is given to no app: open beside a closed card, it is
    // not said
    const open = names.filter(v => (nodes[v] === 'open'));
    const is_rocm = closed.every(v => (v === KFD));
    const parts = [
        {nodes: open.some(v => (v !== KFD)) ? open : [], said: 'open to apps'},
        {nodes: closed, said: is_rocm ? 'for ROCm, closed to apps' : 'closed to apps'},
    ].filter(v => (v.nodes.length > 0));
    const nvidia = (device === 'gpu') ? nvidia_said(machine) : null;
    const said = parts.map(v => `${v.nodes.join(', ')} ${v.said}`).join(' · ');
    const nvidia_line = (nvidia === null) ? '' : `${nvidia_said.NVIDIA} ${nvidia.said}`;
    const [value = '', ...more] = [said, nvidia_line].filter(v => (v !== ''));
    return {label: LABELS[device], value, more, closed, parts, nvidia};
}

export default device_fact_of;
