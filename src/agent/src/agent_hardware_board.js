const agent_hardware_named = require('./agent_hardware_named');
const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const DMI_DIR = 'sys/class/dmi/id';
const TPM_BY_MAJOR = {1: '1.2', 2: '2.0'};

// What a computer stands in, by the number its BIOS has for it
const CHASSIS_BY_TYPE = {
    3: 'desktop',
    4: 'desktop',
    5: 'desktop',
    6: 'tower',
    7: 'tower',
    8: 'notebook',
    9: 'notebook',
    10: 'notebook',
    13: 'all in one',
    14: 'notebook',
    17: 'server',
    23: 'server',
    28: 'server blade',
    30: 'tablet',
    31: 'convertible notebook',
    32: 'tablet with a keyboard',
    34: 'embedded',
    35: 'mini PC',
    36: 'stick PC',
};

// The computer and its board. The serial numbers, the UUID and the asset tag beside them are not read.
//
//     pci   every device on PCI (agent_hardware_pci)
//     ->    {vendor, product, family, board_vendor, board, board_version, chipset, host_bridge, bios_vendor,
//           bios, bios_date, boot: 'UEFI', is_secure_boot, tpm: '2.0', chassis: 'desktop'}
async function agent_hardware_board(base, pci)
{
    const [vendor, product, family, board_vendor, board, board_version, bios_vendor, bios, bios_date, chassis] = await Promise.all(['sys_vendor', 'product_name', 'product_family', 'board_vendor', 'board_name', 'board_version', 'bios_vendor', 'bios_version', 'bios_date', 'chassis_type'].map(v => dmi_read(base, v)));
    const [model, firmware, is_secure_boot, tpm] = await Promise.all([
        agent_hardware_read.text(path.join(base, 'proc/device-tree/model')),
        agent_hardware_read.names(path.join(base, 'sys/firmware')),
        secure_boot_read(base),
        tpm_read(base),
    ]);
    return agent_hardware_read.known({
        vendor,
        product: product || model,
        family,
        board_vendor,
        board,
        board_version,
        chipset: name_of(pci, '0x0601'),
        host_bridge: name_of(pci, '0x0600'),
        bios_vendor,
        bios,
        bios_date,
        boot: boot_of(firmware),
        is_secure_boot,
        tpm,
        chassis: CHASSIS_BY_TYPE[chassis] || null,
    });
}

async function dmi_read(base, name)
{
    return agent_hardware_named(await agent_hardware_read(path.join(base, DMI_DIR, name)));
}

// The first of its class: an AMD processor has a dozen host bridges, and the first is the one with a name
function name_of(pci, code)
{
    const found = pci.find(v => ((v.class !== null) && v.class.startsWith(code)));
    return (found === undefined) ? null : found.name;
}

// The folder is empty in a container, and has no acpi on a board without a BIOS: nobody can say there
function boot_of(firmware)
{
    if (firmware.includes('efi')) {
        return 'UEFI';
    }
    return firmware.includes('acpi') ? 'legacy BIOS' : null;
}

// The last byte of the variable: 1 on, 0 off; null for a computer that has none
async function secure_boot_read(base)
{
    const dir = path.join(base, 'sys/firmware/efi/efivars');
    const name = (await agent_hardware_read.names(dir)).find(v => v.startsWith('SecureBoot-'));
    const text = (name === undefined) ? null : await agent_hardware_read(path.join(dir, name));
    return (text === null) ? null : text.endsWith('\u0001');
}

async function tpm_read(base)
{
    const dir = path.join(base, 'sys/class/tpm');
    const name = (await agent_hardware_read.names(dir)).find(v => /^tpm\d+$/.test(v));
    const major = (name === undefined) ? null : await agent_hardware_read.text(path.join(dir, name, 'tpm_version_major'));
    return TPM_BY_MAJOR[major] || null;
}

module.exports = agent_hardware_board;
