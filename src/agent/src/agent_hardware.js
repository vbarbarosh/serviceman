const agent_hardware_batteries = require('./agent_hardware_batteries');
const agent_hardware_board = require('./agent_hardware_board');
const agent_hardware_cpu = require('./agent_hardware_cpu');
const agent_hardware_disks = require('./agent_hardware_disks');
const agent_hardware_gpus = require('./agent_hardware_gpus');
const agent_hardware_memory = require('./agent_hardware_memory');
const agent_hardware_networks = require('./agent_hardware_networks');
const agent_hardware_pci = require('./agent_hardware_pci');
const agent_hardware_read = require('./agent_hardware_read');
const agent_hardware_sounds = require('./agent_hardware_sounds');
const agent_hardware_usb = require('./agent_hardware_usb');

// The hardware of this machine, as its kernel says it to any user: nothing here needs root, and nothing is
// started for it but nvidia-smi, where NVIDIA's driver has a card that is awake. What is not known has no
// key; a machine that says nothing has every part, empty.
//
// Never read: a serial number, a UUID, an asset tag, a network card's address.
//
//     base   a folder that stands for the root of the machine
//     ->     {cpu, memory, gpus, board, disks, raids, networks, sounds, batteries, usb, pci}
async function agent_hardware(base = '/')
{
    const pci = await agent_hardware_pci(base);
    const [cpu, memory, gpus, board, disks, raids, networks, sounds, batteries, usb] = await Promise.all([
        agent_hardware_cpu(base),
        agent_hardware_memory(base),
        agent_hardware_gpus(base, pci),
        agent_hardware_board(base, pci),
        agent_hardware_disks(base, pci),
        agent_hardware_disks.raids(base),
        agent_hardware_networks(base, pci),
        agent_hardware_sounds(base),
        agent_hardware_batteries(base),
        agent_hardware_usb(base),
    ]);
    return {
        cpu,
        memory,
        gpus,
        board,
        disks,
        raids,
        networks,
        sounds,
        batteries,
        usb,
        pci: pci.map(v => agent_hardware_read.known({slot: v.slot, id: v.id, kind: v.kind, name: v.name, driver: v.driver})),
    };
}

module.exports = agent_hardware;
