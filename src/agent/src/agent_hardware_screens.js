const agent_hardware_pci = require('./agent_hardware_pci');
const agent_hardware_read = require('./agent_hardware_read');
const fs = require('fs');
const path = require('path');

const DIR = 'sys/class/drm';
const CARDS_MAX = 32;

// Where a screen says of itself four things of 18 bytes each, and the mark of its name among them. Its
// serial number is another of the four
const DESCRIPTORS = [54, 72, 90, 108];
const DESCRIPTOR_LENGTH = 18;
const NAME_MARK = [0, 0, 0, 0xfc, 0];

// What draws here, and the screens on it. The kernel keeps what each screen said when it was plugged in:
// nothing is asked of a card or a screen.
//
//     [{slot: '0000:01:00.0', driver: 'amdgpu', screens: [{connector: 'DP-1', name, resolution: '2560x1440'}]}]
async function agent_hardware_screens(base)
{
    const names = await agent_hardware_read.names(path.join(base, DIR));
    const cards = names.filter(v => /^card\d+$/.test(v)).slice(0, CARDS_MAX);
    return await Promise.all(cards.map(v => card_read(base, v, names.filter(vv => vv.startsWith(`${v}-`)))));
}

async function card_read(base, card, connectors)
{
    const device = path.join(base, DIR, card, 'device');
    const screens = [];
    for (const connector of connectors) {
        const dir = path.join(base, DIR, connector);
        if (await agent_hardware_read.text(path.join(dir, 'status')) === 'connected') {
            const modes = await agent_hardware_read(path.join(dir, 'modes'));
            const resolution = agent_hardware_read.clean((modes === null) ? null : modes.split('\n')[0]);
            screens.push(agent_hardware_read.known({connector: connector.slice(card.length + 1), name: await screen_name_read(path.join(dir, 'edid')), resolution}));
        }
    }
    return {slot: agent_hardware_pci.slot_of(await agent_hardware_read.place(device)), driver: await agent_hardware_read.link_name(path.join(device, 'driver')), screens};
}

async function screen_name_read(file)
{
    const edid = await fs.promises.readFile(file).catch(() => Buffer.alloc(0));
    const at = DESCRIPTORS.find(v => NAME_MARK.every((vv, i) => (edid[v + i] === vv)));
    return (at === undefined) ? null : agent_hardware_read.clean(edid.toString('latin1', at + NAME_MARK.length, at + DESCRIPTOR_LENGTH));
}

module.exports = agent_hardware_screens;
