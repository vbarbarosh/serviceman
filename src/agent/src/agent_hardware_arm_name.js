// The ARM cores a server, a board or a Mac has, by who made the core and its part number: /proc/cpuinfo
// says the two numbers and no name
const NAME_BY_PART = {
    '0x41 0xc07': 'Cortex-A7',
    '0x41 0xd03': 'Cortex-A53',
    '0x41 0xd04': 'Cortex-A35',
    '0x41 0xd05': 'Cortex-A55',
    '0x41 0xd07': 'Cortex-A57',
    '0x41 0xd08': 'Cortex-A72',
    '0x41 0xd09': 'Cortex-A73',
    '0x41 0xd0a': 'Cortex-A75',
    '0x41 0xd0b': 'Cortex-A76',
    '0x41 0xd0c': 'Neoverse N1',
    '0x41 0xd0d': 'Cortex-A77',
    '0x41 0xd40': 'Neoverse V1',
    '0x41 0xd41': 'Cortex-A78',
    '0x41 0xd44': 'Cortex-X1',
    '0x41 0xd49': 'Neoverse N2',
    '0x41 0xd4f': 'Neoverse V2',
    '0x51 0x001': 'Qualcomm Oryon',
    '0x61 0x000': 'Apple',
    '0x61 0x022': 'Apple M1',
    '0x61 0x023': 'Apple M1',
    '0x61 0x032': 'Apple M2',
    '0x61 0x033': 'Apple M2',
    '0xc0 0xac3': 'Ampere-1',
    '0xc0 0xac4': 'Ampere-1a',
};

// agent_hardware_arm_name('0x41', '0xd0b') is 'Cortex-A76'; the numbers for a core that is not here
function agent_hardware_arm_name(implementer, part)
{
    return NAME_BY_PART[`${implementer} ${part}`] || `implementer ${implementer}, part ${part}`;
}

module.exports = agent_hardware_arm_name;
