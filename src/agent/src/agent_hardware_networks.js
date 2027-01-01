const agent_hardware_pci = require('./agent_hardware_pci');
const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const DIR = 'sys/class/net';
const NETWORKS_MAX = 64;

// One plugged in by USB may be named after its address, enx0200c0a80001
const RE_ADDRESS = /^(\w+x)[0-9a-f]{12}$/;

// The network cards: what each is and how it stands. No address of theirs is read, and one in a name is
// taken out of it.
//
//     pci   every device on PCI (agent_hardware_pci)
//     ->    [{name: 'enp5s0', card, driver, is_wifi, state: 'up', mbits: 1000}]
async function agent_hardware_networks(base, pci)
{
    const names = await agent_hardware_read.names(path.join(base, DIR));
    const cards = await Promise.all(names.map(v => card_read(base, v, pci)));
    return cards.filter(v => (v !== null)).slice(0, NETWORKS_MAX);
}

// null for one that is no card: a bridge, a tunnel, a container's end of a wire
async function card_read(base, name, pci)
{
    const dir = path.join(base, DIR, name);
    const place = await agent_hardware_read.place(path.join(dir, 'device'));
    if (place === null) {
        return null;
    }
    const device = pci.find(v => (v.slot === agent_hardware_pci.slot_of(place)));
    const pci_name = (device === undefined) ? null : device.name;
    const [card, driver, parts, state] = await Promise.all([
        /\/usb\d+\//.test(place) ? usb_name(path.dirname(place)) : pci_name,
        agent_hardware_read.link_name(path.join(dir, 'device/driver')),
        agent_hardware_read.names(dir),
        agent_hardware_read.text(path.join(dir, 'operstate')),
    ]);

    // The speed is asked of the card: of one that is down or sleeps it is not
    const is_asked = (state === 'up') && ((device === undefined) || (device.power === 'active'));
    const mbits = is_asked ? await agent_hardware_read.number(path.join(dir, 'speed')) : null;
    return agent_hardware_read.known({
        name: name.replace(RE_ADDRESS, '$1…'),
        card,
        driver,
        is_wifi: parts.includes('wireless') || parts.includes('phy80211') || null,
        state,
        mbits: (mbits > 0) ? mbits : null,
    });
}

async function usb_name(dir)
{
    const words = await Promise.all(['manufacturer', 'product'].map(v => agent_hardware_read.text(path.join(dir, v))));
    return agent_hardware_read.clean(words.filter(v => (v !== null)).join(' '));
}

module.exports = agent_hardware_networks;
