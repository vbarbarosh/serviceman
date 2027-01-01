const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const RE_PROPERTY = /^E:([A-Z0-9_]+)=(.*)$/gm;

// What udev keeps of a device, open to any user: the properties whose names fit `wanted`, cleaned. The
// serial numbers that stand beside them there are not picked up.
//
//     await agent_hardware_udev('/', '+pci:0000:01:00.0', /^ID_MODEL_FROM_DATABASE$/)
//     {ID_MODEL_FROM_DATABASE: 'GA104 [GeForce RTX 3070]'}
async function agent_hardware_udev(base, id, wanted)
{
    const text = await agent_hardware_read(path.join(base, 'run/udev/data', id));
    const found = Array.from((text === null) ? [] : text.matchAll(RE_PROPERTY)).filter(v => wanted.test(v[1]));
    return Object.fromEntries(found.map(v => [v[1], agent_hardware_read.clean(v[2])]));
}

module.exports = agent_hardware_udev;
