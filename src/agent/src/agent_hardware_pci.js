const agent_hardware_pci_class = require('./agent_hardware_pci_class');
const agent_hardware_pci_names = require('./agent_hardware_pci_names');
const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const DIR = 'sys/bus/pci/devices';
const DEVICES_MAX = 256;
const RE_SLOT = /^[0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7]$/;

// Every device on PCI, by its slot. The kernel keeps all of this itself, so that one that sleeps is not
// asked anything; what has to be asked of a device is asked only where its `power` is 'active'.
//
//     [{slot: '0000:01:00.0', class: '0x030000', kind: 'Video card', id: '10de:2484', name, driver, power}]
async function agent_hardware_pci(base)
{
    const slots = (await agent_hardware_read.names(path.join(base, DIR))).filter(v => RE_SLOT.test(v)).sort().slice(0, DEVICES_MAX);
    const devices = await Promise.all(slots.map(v => device_read(base, v)));
    const names = await agent_hardware_pci_names(base, devices);
    return devices.map((v, i) => ({slot: v.slot, class: v.class, kind: agent_hardware_pci_class(v.class), id: `${v.vendor}:${v.device}`, name: names[i], driver: v.driver, power: v.power}));
}

// The slot a device hangs on, by the place it has under /sys: the last one on the way to it, where the
// bridges come first; null for one that is not on PCI
agent_hardware_pci.slot_of = function (place) {
    const slots = (place === null) ? [] : place.split('/').filter(v => RE_SLOT.test(v));
    return (slots.length === 0) ? null : slots[slots.length - 1];
};

// A device's link, as it runs and at its best: {speed: 16, width: 4, speed_max: 16, width_max: 4}, in GT/s
// and lanes. Its registers are on the device, and reading them wakes it: null for one that sleeps, and for
// one inside the processor, which has no link
agent_hardware_pci.link_read = async function (base, device) {
    if ((device === undefined) || (device.power !== 'active')) {
        return null;
    }
    const files = ['current_link_speed', 'current_link_width', 'max_link_speed', 'max_link_width'];
    const texts = await Promise.all(files.map(v => agent_hardware_read.text(path.join(base, DIR, device.slot, v))));
    const [speed, width, speed_max, width_max] = texts.map(v => Number.parseFloat(v));
    return ((speed > 0) && (width > 0)) ? {speed, width, speed_max, width_max} : null;
};

async function device_read(base, slot)
{
    const dir = path.join(base, DIR, slot);
    const [vendor, device, code, driver, power] = await Promise.all([
        agent_hardware_read.text(path.join(dir, 'vendor')),
        agent_hardware_read.text(path.join(dir, 'device')),
        agent_hardware_read.text(path.join(dir, 'class')),
        agent_hardware_read.link_name(path.join(dir, 'driver')),
        agent_hardware_read.text(path.join(dir, 'power/runtime_status')),
    ]);
    return {slot, vendor: digits_of(vendor), device: digits_of(device), class: code, driver, power};
}

function digits_of(text)
{
    return (text === null) ? '????' : text.replace('0x', '');
}

module.exports = agent_hardware_pci;
