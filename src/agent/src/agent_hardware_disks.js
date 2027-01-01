const agent_hardware_pci = require('./agent_hardware_pci');
const agent_hardware_read = require('./agent_hardware_read');
const agent_hardware_udev = require('./agent_hardware_udev');
const path = require('path');

const DIR = 'sys/block';
const DISKS_MAX = 128;
const SECTOR_BYTES = 512;

// How a disk hangs on the computer, by a word on the way to it under /sys; the first that fits
const WAYS = [
    ['USB', /\/usb\d+\//],
    ['virtio', /\/virtio\d+\//],
    ['SATA', /\/ata\d+\//],
    ['NVMe', /\/nvme\//],
    ['SD', /\/mmc_host\//],
    ['Xen', /\/vbd-/],
    ['Hyper-V', /\/VMBUS:/i],
];

// What has a name of its own there and is a part of another disk, or made of them: a raid, the parts an
// eMMC starts from, one of the two ways to an NVMe disk
const RE_PART = /^(md\d|mmcblk\d+boot|nvme\d+c\d+n)/;
const VIRTUAL_WAYS = ['virtio', 'Xen', 'Hyper-V'];
const RE_VIRTUAL_MODEL = /QEMU|VBOX|VMware|Virtual/i;

// The disks: what each is, how it hangs on the computer, and its link where it has one of its own. What the
// kernel makes of memory, files and other disks (loop, zram, dm) hangs on nothing and is not one of them.
//
//     pci   every device on PCI (agent_hardware_pci)
//     ->    [{name: 'nvme0n1', model, bytes, kind: 'NVMe', way: 'NVMe', firmware, link}]
async function agent_hardware_disks(base, pci)
{
    const names = (await agent_hardware_read.names(path.join(base, DIR))).filter(v => (RE_PART.test(v) === false));
    const disks = await Promise.all(names.map(v => disk_read(base, v, pci)));
    return disks.filter(v => (v !== null)).slice(0, DISKS_MAX);
}

// The disks made of disks: [{name: 'md0', level: 'raid1', bytes, disks: ['sda1', 'sdb1'], missing: 0}]
agent_hardware_disks.raids = async function (base) {
    const names = (await agent_hardware_read.names(path.join(base, DIR))).filter(v => /^md\d/.test(v));
    return await Promise.all(names.slice(0, DISKS_MAX).map(v => raid_read(path.join(base, DIR, v), v)));
};

async function disk_read(base, name, pci)
{
    const dir = path.join(base, DIR, name);
    const device = await agent_hardware_read.place(path.join(dir, 'device'));
    if (device === null) {
        return null;
    }

    // An NVMe disk with two ways to it is under neither, and its controller says where it is
    const place = name.startsWith('nvme') ? await agent_hardware_read.place(path.join(base, 'sys/class/nvme', name.replace(/n\d+$/, ''))) : device;
    const way = (WAYS.find(v => v[1].test(`${place}/`)) || [null])[0];
    const [model, sectors, firmware, rotates, type, is_removable] = await Promise.all([
        model_read(base, dir),
        agent_hardware_read.number(path.join(dir, 'size')),
        agent_hardware_read.text(path.join(dir, 'device', name.startsWith('nvme') ? 'firmware_rev' : 'rev')),
        agent_hardware_read.text(path.join(dir, 'queue/rotational')),
        agent_hardware_read.text(path.join(dir, 'device/type')),
        agent_hardware_read.text(path.join(dir, 'removable')),
    ]);
    const link = (way === 'NVMe') ? await agent_hardware_pci.link_read(base, pci.find(v => (v.slot === agent_hardware_pci.slot_of(place)))) : null;
    return agent_hardware_read.known({
        name,
        model,
        bytes: (sectors*SECTOR_BYTES) || null,
        kind: kind_of({name, model, way, rotates, type, is_removable}),
        way,
        firmware,
        link,
    });
}

// SCSI has 16 letters for a model and cuts a longer one; udev asked the disk itself and has it whole
async function model_read(base, dir)
{
    const number = await agent_hardware_read.text(path.join(dir, 'dev'));
    const found = await agent_hardware_udev(base, `b${number}`, /^ID_MODEL$/);
    if ((found.ID_MODEL !== undefined) && (found.ID_MODEL !== null)) {
        return agent_hardware_read.clean(found.ID_MODEL.replaceAll('_', ' '));
    }
    return await agent_hardware_read.text(path.join(dir, 'device/model')) || await agent_hardware_read.text(path.join(dir, 'device/name'));
}

// What it keeps its data on. A memory stick says that it turns, so of a USB disk that can be taken out
// nothing is said
function kind_of({name, model, way, rotates, type, is_removable})
{
    if (VIRTUAL_WAYS.includes(way) || RE_VIRTUAL_MODEL.test(model)) {
        return 'virtual';
    }
    if (name.startsWith('nvme')) {
        return 'NVMe';
    }
    if (name.startsWith('mmcblk')) {
        return (type === 'SD') ? 'SD card' : 'eMMC';
    }
    if (name.startsWith('sr')) {
        return 'disc drive';
    }
    if (((way === 'USB') && (is_removable === '1')) || (rotates === null)) {
        return null;
    }
    return (rotates === '1') ? 'HDD' : 'SSD';
}

async function raid_read(dir, name)
{
    const [level, sectors, missing, disks] = await Promise.all([
        agent_hardware_read.text(path.join(dir, 'md/level')),
        agent_hardware_read.number(path.join(dir, 'size')),
        agent_hardware_read.number(path.join(dir, 'md/degraded')),
        agent_hardware_read.names(path.join(dir, 'slaves')),
    ]);
    return agent_hardware_read.known({name, level, bytes: (sectors*SECTOR_BYTES) || null, disks, missing});
}

module.exports = agent_hardware_disks;
