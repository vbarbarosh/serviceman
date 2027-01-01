const agent_hardware_named = require('./agent_hardware_named');
const agent_hardware_pci = require('./agent_hardware_pci');
const agent_hardware_read = require('./agent_hardware_read');
const agent_hardware_screens = require('./agent_hardware_screens');
const agent_shell = require('./agent_shell');
const path = require('path');

// A card whose driver keeps nothing loaded takes a second or two to answer
const SMI_TIMEOUT_MS = 5000;
const SMI_FIELDS = ['pci.bus_id', 'name', 'memory.total', 'driver_version', 'vbios_version'];

// The video cards, each with the screens on it. One that sleeps, as the second card of a notebook does, is
// left asleep: what only the card itself knows, its link and what NVIDIA's own program says, is not asked.
//
//     pci   every device on PCI (agent_hardware_pci)
//     ->    [{slot, id, name, driver, driver_version, is_asleep, vram, shared, vbios, link, screens}]
async function agent_hardware_gpus(base, pci)
{
    const cards = pci.filter(v => ((v.class !== null) && v.class.startsWith('0x03')));
    const [drawing, said_by_slot] = await Promise.all([agent_hardware_screens(base), nvidia_ask(base, cards)]);
    if (cards.length > 0) {
        return await Promise.all(cards.map(v => card_read(base, v, said_by_slot[v.slot] || {}, drawing.filter(vv => (vv.slot === v.slot)))));
    }

    // A board such as a Raspberry Pi has its card in the processor, known by its driver alone
    return drawing.filter(v => (v.driver !== null)).map(v => ({driver: v.driver, screens: v.screens}));
}

async function card_read(base, card, said, drawing)
{
    const dir = path.join(base, 'sys/bus/pci/devices', card.slot);
    const [version, vram, shared, vbios, link] = await Promise.all([
        (card.driver === null) ? null : agent_hardware_read.text(path.join(base, 'sys/module', card.driver, 'version')),
        agent_hardware_read.number(path.join(dir, 'mem_info_vram_total')),
        agent_hardware_read.number(path.join(dir, 'mem_info_gtt_total')),
        agent_hardware_read.text(path.join(dir, 'vbios_version')),
        agent_hardware_pci.link_read(base, card),
    ]);
    return agent_hardware_read.known({
        slot: card.slot,
        id: card.id,
        name: said.name || card.name,
        driver: card.driver,
        driver_version: said.driver_version || version,
        is_asleep: (card.power === 'suspended') || null,
        vram: said.vram || vram,
        shared,
        vbios: said.vbios || vbios,
        link,
        screens: drawing.flatMap(v => v.screens),
    });
}

// What NVIDIA's own driver knows of its cards: {'0000:01:00.0': {name, vram, driver_version, vbios}}. Its
// program looks at every one of them, and so wakes them: with one asleep none is asked.
async function nvidia_ask(base, cards)
{
    const out = {};
    const known = await agent_hardware_read.names(path.join(base, 'proc/driver/nvidia/gpus'));
    const asked = cards.filter(v => known.includes(v.slot));
    if ((asked.length === 0) || asked.some(v => (v.power !== 'active'))) {
        return out;
    }
    for (const card of asked) {
        const text = await agent_hardware_read(path.join(base, 'proc/driver/nvidia/gpus', card.slot, 'information'));
        const model = /^Model:(.*)$/m.exec((text === null) ? '' : text);
        out[card.slot] = {name: (model === null) ? null : agent_hardware_read.clean(model[1])};
    }
    const answer = await agent_shell([path.join(base, 'usr/bin/nvidia-smi'), `--query-gpu=${SMI_FIELDS.join(',')}`, '--format=csv,noheader'], {timeout: SMI_TIMEOUT_MS});
    for (const line of (answer.ok ? answer.stdout.split('\n') : [])) {
        const [bus, name, memory, driver_version, vbios] = line.split(',').map(agent_hardware_named);

        // Its slots have eight digits before the first colon, the kernel's four
        const slot = (bus === null) ? '' : bus.slice(-12).toLowerCase();
        if (out[slot] !== undefined) {
            out[slot] = {name, vram: Number.parseInt(memory, 10)*1024*1024 || null, driver_version, vbios};
        }
    }
    return out;
}

module.exports = agent_hardware_gpus;
