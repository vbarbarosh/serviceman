const agent_hardware_named = require('./agent_hardware_named');
const agent_hardware_read = require('./agent_hardware_read');
const agent_hardware_udev = require('./agent_hardware_udev');
const path = require('path');

const MODULES_MAX = 128;

// Of the BIOS' table of the memory, which udev keeps for any user: never the modules' serial numbers
const RE_WANTED = /^MEMORY_(ARRAY_(EC_TYPE|MAX_CAPACITY|NUM_DEVICES)|DEVICE_\d+_(SIZE|TYPE|SPEED_MTS|CONFIGURED_SPEED_MTS|MANUFACTURER|PART_NUMBER|LOCATOR))$/;

// The memory: how much, its modules, and the swap. A virtual machine and a board without a BIOS have no
// table of modules, and theirs is the total alone.
//
//     {total, modules: [{slot, bytes, kind: 'DDR5', mts, mts_made_for, maker, part}], slots, bytes_max, has_ecc,
//     swaps: [{kind: 'file', bytes}]}
async function agent_hardware_memory(base)
{
    const [info, table, swaps, watched] = await Promise.all([
        agent_hardware_read(path.join(base, 'proc/meminfo')),
        agent_hardware_udev(base, '+dmi:id', RE_WANTED),
        agent_hardware_read(path.join(base, 'proc/swaps')),
        agent_hardware_read.names(path.join(base, 'sys/devices/system/edac/mc')),
    ]);
    const total = /^MemTotal:\s*(\d+) kB$/m.exec((info === null) ? '' : info);
    const keys = Array.from(new Set(Object.keys(table).map(v => (/^MEMORY_DEVICE_\d+/.exec(v) || [null])[0]).filter(v => (v !== null))));
    const modules = keys.filter(v => (Number(table[`${v}_SIZE`]) > 0)).slice(0, MODULES_MAX).map(v => module_of(table, v));

    // A server has a part of its slots at each processor: the table numbers them all, and says the count and
    // the most of one part
    const slots_said = Number(table.MEMORY_ARRAY_NUM_DEVICES) || null;
    const is_whole = (keys.length <= slots_said);

    // The table says what the board can do; the kernel watches it where it is on
    const has_ecc = watched.some(v => /^mc\d+$/.test(v)) || ((table.MEMORY_ARRAY_EC_TYPE === undefined) ? null : / ECC$/.test(table.MEMORY_ARRAY_EC_TYPE));
    return agent_hardware_read.known({
        total: (total === null) ? null : Number(total[1])*1024,
        modules,
        slots: is_whole ? slots_said : keys.length,
        bytes_max: (is_whole && Number(table.MEMORY_ARRAY_MAX_CAPACITY)) || null,
        has_ecc: (modules.length === 0) ? null : has_ecc,
        swaps: swaps_of(swaps),
    });
}

function module_of(table, key)
{
    return agent_hardware_read.known({
        slot: agent_hardware_named(table[`${key}_LOCATOR`] || null),
        bytes: Number(table[`${key}_SIZE`]),
        kind: agent_hardware_named(table[`${key}_TYPE`] || null),
        mts: Number(table[`${key}_CONFIGURED_SPEED_MTS`]) || null,
        mts_made_for: Number(table[`${key}_SPEED_MTS`]) || null,
        maker: agent_hardware_named(table[`${key}_MANUFACTURER`] || null),
        part: agent_hardware_named(table[`${key}_PART_NUMBER`] || null),
    });
}

// Each place the memory may be put aside: a partition, a file or zram. Not where a file is: a path can
// say a person's name
function swaps_of(text)
{
    const rows = ((text === null) ? '' : text).split('\n').slice(1).map(v => v.split(/\s+/)).filter(v => (v.length > 3));
    return rows.map(v => ({kind: v[0].startsWith('/dev/zram') ? 'zram' : v[1], bytes: Number(v[2])*1024}));
}

module.exports = agent_hardware_memory;
