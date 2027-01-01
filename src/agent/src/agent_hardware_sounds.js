const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const DIR = 'sys/class/sound';
const RE_CARD = /^ *(\d+) \[.*?\]: .*? - (.*)$/gm;
const CARDS_MAX = 32;

// The sound cards and the chips that play for them: [{number: 0, name: 'HDA Intel PCH', chips: ['Realtek ALC897']}]
async function agent_hardware_sounds(base)
{
    const [text, names] = await Promise.all([
        agent_hardware_read(path.join(base, 'proc/asound/cards')),
        agent_hardware_read.names(path.join(base, DIR)),
    ]);
    const chips = await Promise.all(names.filter(v => /^hwC\d+D\d+$/.test(v)).map(v => chip_read(base, v)));
    const cards = Array.from((text === null) ? [] : text.matchAll(RE_CARD)).slice(0, CARDS_MAX);
    return cards.map(v => ({number: Number(v[1]), name: agent_hardware_read.clean(v[2]), chips: chips.filter(vv => ((vv.card === v[1]) && (vv.name !== null))).map(vv => vv.name)}));
}

// hwC0D2 is the chip at 2 of the card 0
async function chip_read(base, name)
{
    const words = await Promise.all(['vendor_name', 'chip_name'].map(v => agent_hardware_read.text(path.join(base, DIR, name, v))));
    return {card: /\d+/.exec(name)[0], name: agent_hardware_read.clean(words.filter(v => (v !== null)).join(' '))};
}

module.exports = agent_hardware_sounds;
