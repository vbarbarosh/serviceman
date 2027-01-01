// The PCI classes a computer has, in words, by the class and the subclass; then by the class alone
const WORDS_BY_CLASS = {
    '0100': 'SCSI controller',
    '0104': 'RAID controller',
    '0106': 'SATA controller',
    '0107': 'SAS controller',
    '0108': 'NVMe controller',
    '0200': 'Ethernet controller',
    '0300': 'Video card',
    '0302': '3D controller',
    '0380': 'Display controller',
    '0403': 'Audio device',
    '0600': 'Host bridge',
    '0601': 'ISA bridge',
    '0604': 'PCI bridge',
    '0700': 'Serial controller',
    '0805': 'SD card controller',
    '0806': 'IOMMU',
    '0c03': 'USB controller',
    '0c05': 'SMBus',
    '0d11': 'Bluetooth controller',
    '01': 'Storage controller',
    '02': 'Network controller',
    '03': 'Display controller',
    '04': 'Multimedia controller',
    '05': 'Memory controller',
    '06': 'Bridge',
    '07': 'Communication controller',
    '08': 'System peripheral',
    '09': 'Input device',
    '0b': 'Processor',
    '0c': 'Serial bus controller',
    '0d': 'Wireless controller',
    '10': 'Encryption controller',
    '11': 'Signal processing controller',
    '12': 'Processing accelerator',
};

// A PCI device's class in words: agent_hardware_pci_class('0x010802') is 'NVMe controller'; 'Device' for
// one that is not here
function agent_hardware_pci_class(code)
{
    const digits = (code === null) ? '' : code.replace('0x', '');
    return WORDS_BY_CLASS[digits.slice(0, 4)] || WORDS_BY_CLASS[digits.slice(0, 2)] || 'Device';
}

module.exports = agent_hardware_pci_class;
