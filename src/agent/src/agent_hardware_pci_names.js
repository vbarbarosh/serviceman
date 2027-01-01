const agent_hardware_read = require('./agent_hardware_read');
const agent_hardware_udev = require('./agent_hardware_udev');
const fs = require('fs');
const path = require('path');
const util = require('util');
const zlib = require('zlib');

// The list of every PCI device by its ids, where a distribution puts it
const LISTS = ['usr/share/misc/pci.ids', 'usr/share/hwdata/pci.ids', 'usr/share/hwdata/pci.ids.gz'];
const RE_FROM_DATABASE = /^ID_(VENDOR|MODEL)_FROM_DATABASE$/;

// What a maker's name ends with and nobody says
const RE_COMPANY = /,? (Corporation|Corp\.?|Inc\.?|Co\.?,? Ltd\.?|Ltd\.?|Limited)$/;
const gunzip = util.promisify(zlib.gunzip);

// The names found so far, by folder and ids, for the process's life: the list is a megabyte and a half,
// a machine's devices are a few of its lines and do not change
const name_by_key = new Map();

// The names of these devices, in their order; null for one nothing names
//
//     devices   [{slot: '0000:01:00.0', vendor: '10de', device: '2484'}]
//     ->        ['NVIDIA GA104 [GeForce RTX 3070]']
async function agent_hardware_pci_names(base, devices)
{
    const asked = devices.filter(v => (name_by_key.has(key_of(base, v)) === false));
    if (asked.length > 0) {
        const text = await list_read(base);
        const names = (text === null) ? await Promise.all(asked.map(v => udev_name(base, v))) : names_from_list(text, asked);
        for (let i = 0, end = asked.length; i < end; ++i) {
            name_by_key.set(key_of(base, asked[i]), names[i]);
        }
    }
    return devices.map(v => name_by_key.get(key_of(base, v)));
}

function key_of(base, {vendor, device})
{
    return `${base} ${vendor}:${device}`;
}

async function list_read(base)
{
    for (const file of LISTS) {
        try {
            const bytes = await fs.promises.readFile(path.join(base, file));
            return (file.endsWith('.gz') ? await gunzip(bytes) : bytes).toString('utf8');
        }
        catch {
            // This distribution has it elsewhere, or has none
        }
    }
    return null;
}

// A vendor's line is `10de  NVIDIA Corporation`, and its devices follow it, each after a tab. The classes
// come after the vendors, and their lines begin with a C
function names_from_list(text, devices)
{
    const wanted = new Set(devices.map(v => v.vendor));
    const vendor_by_id = {};
    const device_by_ids = {};
    let vendor = null;
    for (const line of text.split('\n')) {
        if (/^[0-9a-f]{4} /.test(line)) {
            vendor = wanted.has(line.slice(0, 4)) ? line.slice(0, 4) : null;
            if (vendor !== null) {
                vendor_by_id[vendor] = line.slice(4);
            }
        }
        else if ((vendor !== null) && /^\t[0-9a-f]{4} /.test(line)) {
            device_by_ids[`${vendor}:${line.slice(1, 5)}`] = line.slice(5);
        }
    }
    return devices.map(v => name_of(vendor_by_id[v.vendor], device_by_ids[`${v.vendor}:${v.device}`], v));
}

async function udev_name(base, device)
{
    const found = await agent_hardware_udev(base, `+pci:${device.slot}`, RE_FROM_DATABASE);
    return name_of(found.ID_VENDOR_FROM_DATABASE, found.ID_MODEL_FROM_DATABASE, device);
}

// "Intel Corporation" is Intel, and "Advanced Micro Devices, Inc. [AMD/ATI]" is AMD/ATI
function name_of(vendor, model, device)
{
    if ((vendor === undefined) || (vendor === null)) {
        return null;
    }
    const short = /\[(.+)\]$/.exec(vendor);
    const maker = (short === null) ? vendor.replace(RE_COMPANY, '') : short[1];
    return agent_hardware_read.clean(`${maker} ${model || `device ${device.device}`}`);
}

module.exports = agent_hardware_pci_names;
