import plural from './plural.js';
import size_short from './size_short.js';

const KB = 1024;
const MB = 1024*KB;

// The PCIe generation by how fast one lane of it is, in GT/s
const PCIE_BY_SPEED = {2.5: '1.0', 5: '2.0', 8: '3.0', 16: '4.0', 32: '5.0', 64: '6.0'};

// A machine's hardware, as its agent answers it (agent_hardware), in the blocks its Machine card shows and
// its copied text says: [{title, facts: [{label, value, more, is_bad}], is_folded}]. `value` is what the
// fact says, `more` a list of what matters less. What was not read makes no fact, and a block with none
// is not there.
function machine_facts_of(hardware)
{
    const board = hardware.board || {};
    const gpus = list_of(hardware.gpus);
    const batteries = list_of(hardware.batteries);
    const blocks = [
        {title: 'Processor', facts: processor_facts_of(hardware.cpu || {}, board)},
        {title: 'Memory', facts: memory_facts_of(hardware.memory || {})},
        ...gpus.map((v, i) => ({title: numbered('Video card', i, gpus.length), facts: gpu_facts_of(v)})),
        {title: 'Motherboard', facts: board_facts_of(board)},
        {title: 'Disks', facts: list_of(hardware.disks).map(disk_fact_of).concat(list_of(hardware.raids).map(raid_fact_of))},
        {title: 'Network', facts: list_of(hardware.networks).map(network_fact_of)},
        {title: 'Sound', facts: list_of(hardware.sounds).map(v => fact_of(`Card ${v.number}`, [v.name].concat(v.chips)))},
        ...batteries.map((v, i) => ({title: numbered('Battery', i, batteries.length), facts: battery_facts_of(v)})),
        {title: 'USB', facts: list_of(hardware.usb).map(v => fact_of(v.port, [v.name, v.id, rate_said(v.mbits)])), is_folded: true},
        {title: 'PCI', facts: list_of(hardware.pci).map(v => fact_of(v.kind, [v.name, v.id, v.slot, v.driver])), is_folded: true},
    ];
    for (const block of blocks) {
        block.facts = block.facts.filter(v => (v !== null));
    }
    return blocks.filter(v => (v.facts.length > 0));
}

function processor_facts_of(cpu, board)
{
    const threads = cpu.threads ? plural(cpu.threads, '# thread', '# threads') : null;
    const kinds = (cpu.cores_fast && cpu.cores_small) ? `${cpu.cores_fast} performance, ${cpu.cores_small} efficient` : null;
    const mhz_max = cpu.mhz_max ? `at most ${ghz_said(cpu.mhz_max)}` : null;
    return [
        fact_of('Model', [cpu.model]),
        cpu.is_virtual ? fact_of('Virtual machine', [maker_and(board.vendor, board.product) || 'yes']) : null,
        (cpu.sockets > 1) ? fact_of('Sockets', [cpu.sockets]) : null,
        fact_of('Cores', [cpu.cores, threads, kinds]),
        fact_of('Speed', [ghz_said(cpu.mhz), mhz_max]),
        fact_of('Cache', [cache_said('L3', cpu.l3), cache_said('L2', cpu.l2), cache_said('L1', cpu.l1)]),
        fact_of('Instructions', [Array.isArray(cpu.sets) ? cpu.sets.join(', ') : null]),
        fact_of('Virtualization', [cpu.virtualization]),
        (cpu.numa_nodes > 1) ? fact_of('NUMA nodes', [cpu.numa_nodes]) : null,
        fact_of('Governor', [cpu.governor, cpu.driver]),
        fact_of('Family', [cpu.family, cpu.model_number && `model ${cpu.model_number}`, cpu.stepping && `stepping ${cpu.stepping}`]),
        fact_of('Microcode', [cpu.microcode]),
    ];
}

function memory_facts_of(memory)
{
    const modules = list_of(memory.modules);
    const installed = modules.reduce((sum, v) => sum + (v.bytes || 0), 0);
    const total = memory.total ? size_short(memory.total) : null;
    const bytes_max = memory.bytes_max ? `at most ${size_short(memory.bytes_max)}` : null;
    return [
        (installed > 0) ? fact_of('Installed', [size_short(installed), total && `${total} usable`]) : fact_of('Total', [total]),
        ...modules.map((v, i) => fact_of(`Module ${i + 1}`, [v.bytes && size_short(v.bytes), v.kind, module_speed_said(v), maker_and(v.maker, v.part), v.slot])),
        memory.slots ? fact_of('Slots', [`${modules.length} of ${memory.slots} used`, bytes_max]) : null,
        (typeof memory.has_ecc === 'boolean') ? fact_of('ECC', [memory.has_ecc ? 'yes' : 'no']) : null,
        ...list_of(memory.swaps).map(v => fact_of('Swap', [size_short(v.bytes), v.kind])),
    ];
}

// The speed it runs at, and the one it is made for where that is another
function module_speed_said(module)
{
    if (module.mts && module.mts_made_for && (module.mts !== module.mts_made_for)) {
        return `${module.mts} of ${module.mts_made_for} MT/s`;
    }
    const mts = module.mts || module.mts_made_for;
    return mts ? `${mts} MT/s` : null;
}

function gpu_facts_of(gpu)
{
    return [
        fact_of('Name', [gpu.name]),
        gpu.is_asleep ? fact_of('Power', ['asleep']) : null,
        fact_of('Memory', [gpu.vram && size_short(gpu.vram), gpu.shared && `${size_short(gpu.shared)} shared`]),
        fact_of('Driver', [gpu.driver, gpu.driver_version]),
        fact_of('Link', link_said(gpu.link)),
        fact_of('VBIOS', [gpu.vbios]),
        fact_of('PCI', [gpu.slot, gpu.id]),
        ...list_of(gpu.screens).map(v => fact_of(v.connector, [v.name || 'screen', v.resolution])),
    ];
}

function board_facts_of(board)
{
    const secure_boot = (typeof board.is_secure_boot === 'boolean') ? `Secure Boot ${board.is_secure_boot ? 'on' : 'off'}` : null;
    return [
        board.product ? fact_of('Computer', [maker_and(board.vendor, board.product), board.family]) : null,
        fact_of('Board', [maker_and(board.board_vendor, board.board), board.board_version]),
        fact_of('Chassis', [board.chassis]),
        fact_of('Chipset', [board.chipset]),
        fact_of('Host bridge', [board.host_bridge]),
        fact_of('BIOS', [board.bios, board.bios_vendor, board.bios_date]),
        fact_of('Boot', [board.boot, secure_boot]),
        fact_of('TPM', [board.tpm]),
    ];
}

function disk_fact_of(disk)
{
    // NVMe by NVMe, an SD card by SD: said once
    const way = (disk.kind || '').includes(disk.way) ? null : disk.way;
    return fact_of(disk.name, [disk.model, disk.bytes && size_short(disk.bytes), disk.kind, way, ...link_said(disk.link), disk.firmware && `firmware ${disk.firmware}`]);
}

function raid_fact_of(raid)
{
    const missing = (raid.missing > 0) ? plural(raid.missing, '# disk missing', '# disks missing') : null;
    const disks = Array.isArray(raid.disks) ? raid.disks.join(', ') : null;
    const fact = fact_of(raid.name, [missing, raid.level, raid.bytes && size_short(raid.bytes), disks]);
    return ((missing === null) || (fact === null)) ? fact : Object.assign(fact, {is_bad: true});
}

function network_fact_of(network)
{
    return fact_of(network.name, [network.card, network.is_wifi && 'Wi-Fi', network.driver, network.state, rate_said(network.mbits)]);
}

function battery_facts_of(battery)
{
    const wh = (battery.wh && battery.wh_made_for) ? `${battery.wh} of ${battery.wh_made_for} Wh` : null;
    return [
        fact_of('Model', [maker_and(battery.maker, battery.model), battery.technology]),
        fact_of('Holds', [battery.health && `${battery.health}% of new`, wh]),
        fact_of('Cycles', [battery.cycles]),
    ];
}

// The best both ends of a link can do, and what it runs at now where that is less, as a card at rest has it
function link_said(link)
{
    if (!link) {
        return [];
    }
    const now = pcie_said(link.speed, link.width);
    const most = pcie_said(link.speed_max, link.width_max);
    return (now && most && (now !== most)) ? [most, `now ${now}`] : [most || now];
}

function pcie_said(speed, width)
{
    return (speed && width) ? `PCIe ${PCIE_BY_SPEED[speed] || `${speed} GT/s`} x${width}` : null;
}

function cache_said(level, bytes)
{
    if (!bytes) {
        return null;
    }
    return (bytes < MB) ? `${level} ${Math.round(bytes/KB)} KB` : `${level} ${Number((bytes/MB).toFixed(1))} MB`;
}

function ghz_said(mhz)
{
    return mhz ? `${Number((mhz/1000).toFixed(2))} GHz` : null;
}

// How fast a network card or a USB device is, in Mbit/s as the kernel has it
function rate_said(mbits)
{
    if (!mbits) {
        return null;
    }
    return (mbits < 1000) ? `${mbits} Mbit/s` : `${Number((mbits/1000).toFixed(1))} Gbit/s`;
}

// A maker and its model; the maker once where the model starts with it
function maker_and(maker, model)
{
    if (maker && model && model.toLowerCase().startsWith(maker.toLowerCase())) {
        return model;
    }
    return [maker, model].filter(v => v).join(' ');
}

function numbered(title, i, count)
{
    return (count > 1) ? `${title} ${i + 1}` : title;
}

// A fact of what is known in `said`, the first its value; null where nothing is
function fact_of(label, said)
{
    const known = said.filter(v => v);
    return (known.length === 0) ? null : {label, value: known[0], more: known.slice(1)};
}

// What a machine answers is its own word: a list that is none is an empty one
function list_of(value)
{
    return Array.isArray(value) ? value.filter(v => ((typeof v === 'object') && (v !== null))) : [];
}

export default machine_facts_of;
