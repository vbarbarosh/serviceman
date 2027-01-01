const agent_hardware_read = require('./agent_hardware_read');
const agent_hardware_udev = require('./agent_hardware_udev');
const path = require('path');

const DIR = 'sys/bus/usb/devices';
const DEVICES_MAX = 128;

// A device by where it is plugged in, 1-4.2; the ports of the computer itself are usb1, and the parts of a
// device 1-4.2:1.0
const RE_DEVICE = /^\d+-[\d.]+$/;
const RE_FROM_DATABASE = /^ID_(VENDOR|MODEL)_FROM_DATABASE$/;

// What is plugged into USB, inside the computer and out: [{port: '1-4.2', id: '046d:c52b', name, mbits: 12}].
// The serial number a device may have is not read.
async function agent_hardware_usb(base)
{
    const ports = (await agent_hardware_read.names(path.join(base, DIR))).filter(v => RE_DEVICE.test(v));
    return await Promise.all(ports.slice(0, DEVICES_MAX).map(v => device_read(base, v)));
}

async function device_read(base, port)
{
    const [vendor, product, maker, name, mbits, number] = await Promise.all(['idVendor', 'idProduct', 'manufacturer', 'product', 'speed', 'dev'].map(v => agent_hardware_read.text(path.join(base, DIR, port, v))));

    // A device inside a notebook, its Bluetooth among them, has often no words of its own
    const found = (name === null) ? await agent_hardware_udev(base, `c${number}`, RE_FROM_DATABASE) : {ID_VENDOR_FROM_DATABASE: maker, ID_MODEL_FROM_DATABASE: name};
    const words = [found.ID_VENDOR_FROM_DATABASE || maker, found.ID_MODEL_FROM_DATABASE].filter(v => ((v !== undefined) && (v !== null)));
    return agent_hardware_read.known({port, id: `${vendor}:${product}`, name: agent_hardware_read.clean(words.join(' ')), mbits: Number(mbits) || null});
}

module.exports = agent_hardware_usb;
