const fs = require('fs');
const nvidia_lacks = require('./nvidia_lacks');
const path = require('path');

// What a program run in an image may be given of its machine beside its folder: the processor's
// virtualization, for a phone or a computer emulated in it, and the video card, for what computes on
// one. A device that reaches the machine's disks, memory or screen is no matter of an app's.
const KVM = '/dev/kvm';
const DEVICES = [KVM, 'gpu'];

// What opening a device says where the machine has none: no such file, or one with no driver behind
const NOTHING = ['ENOENT', 'ENODEV', 'ENXIO'];

// A video card has a node to compute and draw on, for whoever may open it, and another that is the
// screen, /dev/dri/card0: an app is given the first alone
const CARDS_DIR = '/dev/dri';
const RE_CARD = /^renderD\d+$/;

// What AMD's ROCm computes through, one for all of its cards
const KFD = '/dev/kfd';

// All the cards NVIDIA's own driver runs: no file, but a name docker and podman take for a device.
// What it gives is in a file NVIDIA's toolkit wrote: the nodes, and the libraries (nvidia_lacks)
const NVIDIA = 'nvidia.com/gpu=all';

// Drivers whose node in there is not given: NVIDIA's own, whose card goes by the name above, and those
// of a virtual machine, whose card draws on the processor
const DRIVERS_PASSED_OVER = ['nvidia', 'virtio-pci', 'virtio_gpu', 'vmwgfx'];

// What `docker run` is told for a program to open these devices. `--device` alone puts one in the
// container; it opens for its group on the machine (`crw-rw---- root kvm`), and the program runs as
// an ordinary user. Docker is given that group by its number. A rootless podman numbers groups
// apart, so there the program keeps the groups of whoever runs the agent. A node of a video card
// that went since it was looked up is left out: no container is made with one that is not there.
// NVIDIA's card is no node, and what its name gives opens to everybody.
//
//     program_devices(['/dev/kvm'], {name: 'docker'})                    ['--device', '/dev/kvm', '--group-add', '993']
//     program_devices(['/dev/kvm'], {name: 'podman', rootless: true})    ['--device', '/dev/kvm', '--group-add', 'keep-groups']
function program_devices(devices, engine)
{
    if ((devices === undefined) || (devices === null)) {
        return [];
    }
    const given = devices.filter(v => ([KVM, NVIDIA].includes(v) || fs.existsSync(v)));
    const nodes = given.filter(v => (v !== NVIDIA));
    if (given.length === 0) {
        return [];
    }
    const groups = (is_rootless(engine) && (nodes.length > 0)) ? ['keep-groups'] : Array.from(new Set(nodes.map(group_of)));
    return given.flatMap(v => ['--device', v]).concat(groups.flatMap(v => ['--group-add', v]));
}

// Which of them this machine has, and whether a program here could open each: {'/dev/kvm': 'open'},
// or 'closed'; no key for one the machine lacks. Whoever runs the agent tries it, since a program
// runs as them. Under docker its group is enough too, which docker gives a program whoever they are.
// The video card always has its key, 'none' where the machine lacks one: an agent from before it says
// nothing of it, and is told from a machine that has none.
program_devices.here = function (engine) {
    const out = {};
    const refused = open_refused(KVM);
    if (NOTHING.includes(refused) === false) {
        out[KVM] = stands(KVM, (refused === null), engine);
    }
    out.gpu = gpu_stands(program_devices.gpu_nodes_read(engine));
    return out;
};

// The video cards of this machine an app could compute on, by their nodes, and /dev/kfd beside them
// where it is there: {'/dev/dri/renderD128': 'open', '/dev/kfd': 'closed'}, {} for no card. Those of
// NVIDIA's own driver are one more, by its name: 'nvidia.com/gpu=all'.
//
// Each is judged by its rights and never opened. Opening a card wakes one that sleeps, and this is
// asked with every beat: the second card of a laptop would never sleep again. And /dev/kfd, open to
// this user, says "Invalid argument" where its driver knows no card for ROCm.
//
//     base  a folder that stands for the root of the machine
program_devices.gpu_nodes_read = function (engine, base = '') {
    const out = {};
    const nodes = cards_read(base);
    if ((nodes.length > 0) && fs.existsSync(path.join(base, KFD))) {
        nodes.push(KFD);
    }
    for (const node of nodes) {
        const file = path.join(base, node);
        out[node] = stands(file, may_open(file), engine);
    }
    const lacks = nvidia_lacks(engine, base);
    if (lacks !== null) {
        out[NVIDIA] = (lacks === '') ? 'open' : 'closed';
    }
    return out;
};

// What of a machine the container of a program is given for these devices, a video card by its nodes
// there, as gpu_nodes_read has them: those that are open, and /dev/kfd only beside a card's node. Nothing
// for a machine with none, or whose agent does not say
//
//     program_devices.nodes_of(['/dev/kvm', 'gpu'], {'/dev/dri/renderD128': 'open', '/dev/kfd': 'closed'})
//     ['/dev/kvm', '/dev/dri/renderD128']
program_devices.nodes_of = function (devices, gpu_nodes) {
    const nodes = ((gpu_nodes === undefined) || (gpu_nodes === null)) ? [] : Object.keys(gpu_nodes).filter(v => (gpu_nodes[v] === 'open'));
    const has_node = nodes.some(v => v.startsWith(`${CARDS_DIR}/`));
    const gpu = nodes.filter(v => ((v !== KFD) || has_node));
    return devices.flatMap(v => ((v === 'gpu') ? gpu : [v]));
};

// Those of them a program is not run without. A video card is a wish: what computes on one computes
// on the processor where there is none
program_devices.needs_of = function (devices) {
    return devices.filter(v => (v !== 'gpu'));
};

program_devices.DEVICES = DEVICES;
program_devices.NVIDIA = NVIDIA;

function is_rootless(engine)
{
    return (engine !== undefined) && (engine !== null) && (engine.rootless === true);
}

function group_of(device)
{
    const stat = fs.statSync(device, {throwIfNoEntry: false});
    if (stat === undefined) {
        throw new Error(`this machine has no ${device}`);
    }
    return String(stat.gid);
}

function gpu_stands(gpu_nodes)
{
    if (Object.keys(gpu_nodes).length === 0) {
        return 'none';
    }
    return (program_devices.nodes_of(['gpu'], gpu_nodes).length > 0) ? 'open' : 'closed';
}

// How a device stands to a program: `is_mine` whether whoever runs the agent may open it
function stands(device, is_mine, engine)
{
    return (is_mine || ((is_rootless(engine) === false) && group_opens(device))) ? 'open' : 'closed';
}

function group_opens(device)
{
    const stat = fs.statSync(device, {throwIfNoEntry: false});
    return (stat !== undefined) && ((stat.mode & 0o060) === 0o060);
}

// Why this user cannot open it to read and write, as the system names it: 'EACCES'; null once it did
function open_refused(device)
{
    try {
        fs.closeSync(fs.openSync(device, 'r+'));
        return null;
    }
    catch (error) {
        return error.code;
    }
}

// Whether this user may read and write it, asked of its rights
function may_open(file)
{
    try {
        fs.accessSync(file, fs.constants.R_OK | fs.constants.W_OK);
        return true;
    }
    catch {
        return false;
    }
}

// The nodes of the cards that are one to an app: ['/dev/dri/renderD128']
function cards_read(base)
{
    let names;

    try {
        names = fs.readdirSync(path.join(base, CARDS_DIR));
    }
    catch {
        return [];
    }
    return names.filter(v => (RE_CARD.test(v) && is_card(base, v))).sort().map(v => `${CARDS_DIR}/${v}`);
}

// By the driver behind its node. One with none has no card behind it either
function is_card(base, name)
{
    try {
        const driver = path.basename(fs.realpathSync(path.join(base, '/sys/class/drm', name, 'device', 'driver')));
        return (DRIVERS_PASSED_OVER.includes(driver) === false);
    }
    catch {
        return false;
    }
}

module.exports = program_devices;
