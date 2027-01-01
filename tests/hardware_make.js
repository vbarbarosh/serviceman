const fs = require('fs');
const path = require('path');

const PCI_IDS = `#\tSyntax:
# vendor  vendor_name
#\tdevice  device_name\t\t\t\t<-- single tab
8086  Intel Corporation
\t7a04  Z790 Chipset LPC/eSPI Controller
\t7a60  Raptor Lake USB 3.2 Gen 2x2 (20 Gb/s) XHCI Host Controller
\t7a50  Raptor Lake High Definition Audio Controller
\t\t1043 8882  ROG STRIX
\ta703  Raptor Lake-S Host Bridge/DRAM Controller
10de  NVIDIA Corporation
\t2786  AD104 [GeForce RTX 4070]
10ec  Realtek Semiconductor Co., Ltd.
\t8125  RTL8125 2.5GbE Controller
144d  Samsung Electronics Co Ltd
\ta80c  NVMe SSD Controller S4LV008[Pascal]
C 03  Display controller
\t00  VGA compatible controller
`;

// What nobody is to read: each stands where the kernel, udev or a screen has a number of this one machine
const SECRET = 'SECRET-4242';

// Machines made up as linux shows them under /sys, /proc, /run and /usr
//
//     desktop    Intel, two kinds of cores, an NVIDIA card, two modules in four slots, two screens
//     notebook   AMD, a battery, a card in the processor and a second one that sleeps
//     vps        a rented virtual machine: virtio, and no table of its memory
//     board      a Raspberry Pi: ARM, no PCI, no BIOS
//     empty      a folder with nothing in it
const MACHINES = {desktop, notebook, vps, board, empty: () => null};

// Lays one out in a folder, which stands for the root of that machine
function hardware_make(dir, name)
{
    MACHINES[name]({
        file: function (file, text) {
            fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true});
            fs.writeFileSync(path.join(dir, file), text);
        },
        program: function (file, text) {
            this.file(file, text);
            fs.chmodSync(path.join(dir, file), 0o755);
        },
        // The files of a folder, a value a line as the kernel ends each
        files: function (folder, values) {
            for (const [file, value] of Object.entries(values)) {
                this.file(path.join(folder, file), `${value}\n`);
            }
        },
        link: function (file, target) {
            fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true});
            fs.mkdirSync(path.join(dir, target), {recursive: true});
            fs.symlinkSync(path.relative(path.dirname(path.join(dir, file)), path.join(dir, target)), path.join(dir, file));
        },
        // A device on PCI: `place` the way to it, its slot last, ids '10de:2786'
        pci: function (place, code, ids, driver, more) {
            const folder = `sys/devices/pci0000:00/${place}`;
            const [vendor, device] = ids.split(':');
            this.files(folder, Object.assign({class: code, vendor: `0x${vendor}`, device: `0x${device}`, 'power/runtime_status': 'active'}, more));
            this.link(`sys/bus/pci/devices/${path.basename(place)}`, folder);
            if (driver !== null) {
                this.link(`${folder}/driver`, `sys/bus/pci/drivers/${driver}`);
            }
            return folder;
        },
        // A disk: where the kernel has it, and the link the other files of it are found by
        disk: function (name, device, values) {
            this.files(`${device}/block/${name}`, values);
            this.link(`${device}/block/${name}/device`, device);
            this.link(`sys/block/${name}`, `${device}/block/${name}`);
        },
        cpu: function (number, values) {
            this.files(`sys/devices/system/cpu/cpu${number}`, values);
        },
        udev: function (id, values) {
            this.file(`run/udev/data/${id}`, `I:42\n${Object.entries(values).map(v => `E:${v[0]}=${v[1]}\n`).join('')}G:systemd\n`);
        },
    });
    return dir;
}

hardware_make.SECRET = SECRET;

function desktop(rig)
{
    rig.file('usr/share/misc/pci.ids', PCI_IDS);
    rig.file('proc/cpuinfo', cpuinfo(4, {vendor_id: 'GenuineIntel', 'cpu family': 6, model: 183, 'model name': 'Intel(R) Core(TM) i7-14700K', stepping: 1, microcode: '0x129', 'cpu MHz': '800.000', flags: 'fpu vmx aes sse4_2 avx avx2 sha_ni'}));

    // Two threads of one fast core, and two small cores that share a cache
    for (const [number, siblings, cluster, khz_max] of [[0, '0-1', '0-1', 5600000], [1, '0-1', '0-1', 5600000], [2, '2', '2-3', 4300000], [3, '3', '2-3', 4300000]]) {
        rig.cpu(number, {'topology/thread_siblings_list': siblings, 'topology/physical_package_id': 0, 'cpufreq/cpuinfo_max_freq': khz_max, 'cpufreq/base_frequency': 3400000, 'cpufreq/scaling_driver': 'intel_pstate', 'cpufreq/scaling_governor': 'powersave'});
        for (const [index, level, shared, size] of [[0, 1, siblings, '48K'], [1, 1, siblings, '32K'], [2, 2, cluster, '2048K'], [3, 3, '0-3', '33792K']]) {
            rig.cpu(number, {[`cache/index${index}/level`]: level, [`cache/index${index}/shared_cpu_list`]: shared, [`cache/index${index}/size`]: size});
        }
    }
    rig.files('sys/devices', {'cpu_core/cpus': '0-1', 'cpu_atom/cpus': '2-3'});
    rig.files('sys/devices/system/node', {'node0/cpulist': '0-3'});
    rig.file('proc/meminfo', 'MemTotal:       65621440 kB\nMemFree:          120000 kB\n');
    rig.file('proc/swaps', 'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n/home/user/swapfile                     file\t\t8388604\t\t0\t\t-2\n/dev/zram0                              partition\t4194300\t\t0\t\t100\n');
    rig.udev('+dmi:id', Object.assign({MEMORY_ARRAY_NUM_DEVICES: 4, MEMORY_ARRAY_MAX_CAPACITY: 206158430208, MEMORY_ARRAY_EC_TYPE: 'None', MEMORY_DEVICE_0_PRESENT: 0, MEMORY_DEVICE_0_LOCATOR: 'DIMM_A1', MEMORY_DEVICE_2_PRESENT: 0}, module_of(1, 'DIMM_A2'), module_of(3, 'DIMM_B2')));
    rig.files('sys/class/dmi/id', {sys_vendor: 'ASUS', product_name: 'System Product Name', product_family: 'To be filled by O.E.M.', board_vendor: 'ASUSTeK COMPUTER INC.', board_name: 'ROG STRIX Z790-F GAMING WIFI', board_version: 'Rev 1.xx', bios_vendor: 'American Megatrends Inc.', bios_version: '1801', bios_date: '11/15/2026', chassis_type: 3, board_serial: SECRET, product_uuid: SECRET, board_asset_tag: SECRET});
    rig.file('sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c', '\u0006\u0000\u0000\u0000\u0001');
    rig.files('sys/class/tpm/tpm0', {tpm_version_major: 2});

    rig.pci('0000:00:00.0', '0x060000', '8086:a703', null);
    rig.pci('0000:00:1f.0', '0x060100', '8086:7a04', null);
    const audio = rig.pci('0000:00:1f.3', '0x040300', '8086:7a50', 'snd_hda_intel');
    const usb = rig.pci('0000:00:14.0', '0x0c0330', '8086:7a60', 'xhci_hcd');
    const card = rig.pci('0000:00:01.0/0000:01:00.0', '0x030000', '10de:2786', 'nvidia', {current_link_speed: '2.5 GT/s PCIe', current_link_width: 16, max_link_speed: '16.0 GT/s PCIe', max_link_width: 16});
    const nvme = rig.pci('0000:00:06.0/0000:02:00.0', '0x010802', '144d:a80c', 'nvme', {current_link_speed: '16.0 GT/s PCIe', current_link_width: 4, max_link_speed: '16.0 GT/s PCIe', max_link_width: 4});
    const net = rig.pci('0000:00:1c.2/0000:05:00.0', '0x020000', '10ec:8125', 'r8169');

    rig.file('proc/driver/nvidia/gpus/0000:01:00.0/information', `Model: \t\t NVIDIA GeForce RTX 4070\nIRQ:   \t\t 180\nGPU UUID: \t ${SECRET}\nVideo BIOS: \t 95.04.31.00.ab\n`);
    rig.program('usr/bin/nvidia-smi', '#!/bin/sh\n[ "$1 $2" = "--query-gpu=pci.bus_id,name,memory.total,driver_version,vbios_version --format=csv,noheader" ] || exit 1\necho "00000000:01:00.0, NVIDIA GeForce RTX 4070, 12282 MiB, 570.86.10, 95.04.31.00.AB"\n');
    rig.link('sys/class/drm/card0/device', card);
    for (const [connector, status, name, modes] of [['DP-1', 'connected', 'DELL U2723QE', '3840x2160\n2560x1440'], ['HDMI-A-1', 'connected', 'LG ULTRAWIDE', '2560x1080'], ['DP-2', 'disconnected', null, '']]) {
        rig.files(`sys/class/drm/card0-${connector}`, {status, modes});
        rig.file(`sys/class/drm/card0-${connector}/edid`, (name === null) ? '' : edid_of(name));
    }

    rig.files(`${nvme}/nvme/nvme0`, {model: 'Samsung SSD 990 PRO 2TB                 ', firmware_rev: '4B2QJXD7', serial: SECRET});
    rig.link('sys/class/nvme/nvme0', `${nvme}/nvme/nvme0`);
    rig.files(`${nvme}/nvme/nvme0/nvme0n1`, {size: 3907029168, 'queue/rotational': 0, removable: 0, dev: '259:0', wwid: SECRET});
    rig.link(`${nvme}/nvme/nvme0/nvme0n1/device`, `${nvme}/nvme/nvme0`);
    rig.link('sys/block/nvme0n1', `${nvme}/nvme/nvme0/nvme0n1`);
    const sata = 'sys/devices/pci0000:00/0000:00:17.0/ata3/host2/target2:0:0/2:0:0:0';
    rig.files(sata, {vendor: 'ATA', model: 'WDC WD40EZAX-00C', rev: '0A82', type: 0});
    rig.disk('sda', sata, {size: 7814037168, 'queue/rotational': 1, removable: 0, dev: '8:0'});
    rig.udev('b8:0', {ID_MODEL: 'WDC_WD40EZAX-00C8UB0', ID_SERIAL_SHORT: SECRET});
    const stick = `${usb}/usb2/2-3/2-3:1.0/host4/target4:0:0/4:0:0:0`;
    rig.files(stick, {vendor: 'SanDisk', model: 'Ultra', rev: '1.00', type: 0});
    rig.disk('sdb', stick, {size: 120176640, 'queue/rotational': 1, removable: 1, dev: '8:16'});
    rig.files('sys/devices/virtual/block/loop0', {size: 131072});
    rig.link('sys/block/loop0', 'sys/devices/virtual/block/loop0');

    rig.files(`${net}/net/enp5s0`, {operstate: 'up', speed: 2500, address: SECRET});
    rig.link(`${net}/net/enp5s0/device`, net);
    rig.link('sys/class/net/enp5s0', `${net}/net/enp5s0`);
    rig.files('sys/devices/virtual/net/docker0', {operstate: 'up', speed: 10000});
    rig.link('sys/class/net/docker0', 'sys/devices/virtual/net/docker0');

    rig.file('proc/asound/cards', ' 0 [PCH            ]: HDA-Intel - HDA Intel PCH\n                      HDA Intel PCH at 0x6021110000 irq 179\n 1 [NVidia         ]: HDA-Intel - HDA NVidia\n                      HDA NVidia at 0x52080000 irq 17\n');
    rig.files(`${audio}/hwC0D0`, {vendor_name: 'Realtek', chip_name: 'ALC4080'});
    rig.link('sys/class/sound/hwC0D0', `${audio}/hwC0D0`);

    usb_plug(rig, `${usb}/usb1/1-7`, {idVendor: '046d', idProduct: 'c52b', manufacturer: 'Logitech', product: 'USB Receiver', speed: 12, dev: '189:6', serial: SECRET});
    usb_plug(rig, `${usb}/usb2/2-3`, {idVendor: '0781', idProduct: '5581', manufacturer: 'SanDisk', product: 'Ultra', speed: 5000, dev: '189:130', serial: SECRET});
    usb_plug(rig, `${usb}/usb1`, {idVendor: '1d6b', idProduct: '0002', product: 'xHCI Host Controller', speed: 480});
}

// Its second card is NVIDIA's, and sleeps: its link, its sensors and its driver's own words are there to
// be read, and reading any of them would wake a real one
function notebook(rig)
{
    rig.file('proc/cpuinfo', cpuinfo(2, {vendor_id: 'AuthenticAMD', 'cpu family': 25, model: 68, 'model name': 'AMD Ryzen 7 6800H with Radeon Graphics', stepping: 1, microcode: '0xa404102', 'cpu MHz': '1397.000', flags: 'fpu svm aes sse4_2 avx avx2 sha_ni'}));
    for (const number of [0, 1]) {
        rig.cpu(number, {'topology/thread_siblings_list': '0-1', 'topology/physical_package_id': 0, 'cpufreq/cpuinfo_max_freq': 4785000, 'cpufreq/scaling_driver': 'amd-pstate-epp', 'cpufreq/scaling_governor': 'powersave', 'acpi_cppc/nominal_freq': 3200});
    }
    rig.file('proc/meminfo', 'MemTotal:       15577088 kB\n');
    rig.file('proc/swaps', 'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n');
    rig.files('sys/class/dmi/id', {sys_vendor: 'LENOVO', product_name: '82RB', product_family: 'Legion 5 15ARH7H', board_vendor: 'LENOVO', board_name: 'LNVNB161216', board_version: 'None', bios_vendor: 'LENOVO', bios_version: 'K9CN42WW', bios_date: '03/20/2026', chassis_type: 10, product_serial: SECRET, chassis_asset_tag: SECRET});
    rig.files('sys/firmware/efi', {fw_platform_size: 64});

    // No list of PCI names here: udev's own words for each
    const first = rig.pci('0000:00:08.1/0000:05:00.0', '0x030000', '1002:1681', 'amdgpu', {mem_info_vram_total: 536870912, mem_info_gtt_total: 7975469056, vbios_version: '113-REMBRANDT-037', current_link_speed: '16.0 GT/s PCIe', current_link_width: 16, max_link_speed: '16.0 GT/s PCIe', max_link_width: 16});
    rig.pci('0000:00:01.1/0000:01:00.0', '0x030000', '10de:25a0', 'nvidia', {'power/runtime_status': 'suspended', current_link_speed: '2.5 GT/s PCIe', current_link_width: 8, max_link_speed: '16.0 GT/s PCIe', max_link_width: 8, 'hwmon/hwmon5/temp1_input': 41000});
    rig.udev('+pci:0000:05:00.0', {ID_VENDOR_FROM_DATABASE: 'Advanced Micro Devices, Inc. [AMD/ATI]', ID_MODEL_FROM_DATABASE: 'Rembrandt [Radeon 680M]'});
    rig.udev('+pci:0000:01:00.0', {ID_VENDOR_FROM_DATABASE: 'NVIDIA Corporation', ID_MODEL_FROM_DATABASE: 'GA107M [GeForce RTX 3050 Ti Mobile]'});
    rig.file('proc/driver/nvidia/gpus/0000:01:00.0/information', 'Model: \t\t NVIDIA GeForce RTX 3050 Ti Laptop GPU\n');
    rig.files('sys/module/nvidia', {version: '570.86.10'});
    rig.program('usr/bin/nvidia-smi', '#!/bin/sh\necho woken > "$(dirname "$0")/woken"\n');
    rig.link('sys/class/drm/card1/device', first);
    rig.files('sys/class/drm/card1-eDP-1', {status: 'connected', modes: '2560x1600'});
    rig.file('sys/class/drm/card1-eDP-1/edid', edid_of(null));

    const wifi = rig.pci('0000:00:02.3/0000:04:00.0', '0x028000', '10ec:8852', 'rtw89_8852ae');
    rig.files(`${wifi}/net/wlp4s0`, {operstate: 'up', address: SECRET, 'wireless/status': ''});
    rig.link(`${wifi}/net/wlp4s0/device`, wifi);
    rig.link('sys/class/net/wlp4s0', `${wifi}/net/wlp4s0`);

    // Its bluetooth says no name of its own, and a network card on USB has its address for a name
    const usb = 'sys/devices/pci0000:00/0000:00:08.3/0000:07:00.3';
    usb_plug(rig, `${usb}/usb3/3-3`, {idVendor: '0bda', idProduct: '4852', speed: 12, dev: '189:258'});
    rig.udev('c189:258', {ID_VENDOR_FROM_DATABASE: 'Realtek Semiconductor Corp.', ID_MODEL_FROM_DATABASE: 'Bluetooth Radio'});
    usb_plug(rig, `${usb}/usb4/4-1`, {idVendor: '0bda', idProduct: '8153', manufacturer: 'Realtek', product: 'USB 10/100/1000 LAN', speed: 5000, dev: '189:384'});
    rig.files(`${usb}/usb4/4-1/4-1:1.0/net/enx0200c0a80001`, {operstate: 'down', speed: -1});
    rig.link(`${usb}/usb4/4-1/4-1:1.0/net/enx0200c0a80001/device`, `${usb}/usb4/4-1/4-1:1.0`);
    rig.link('sys/class/net/enx0200c0a80001', `${usb}/usb4/4-1/4-1:1.0/net/enx0200c0a80001`);

    rig.files('sys/class/power_supply/BAT0', {manufacturer: 'Celxpert', model_name: 'L21C4PC1', technology: 'Li-poly', status: 'Discharging', capacity: 83, energy_full: 73000000, energy_full_design: 80000000, cycle_count: 127, serial_number: SECRET});
    rig.files('sys/class/power_supply/AC0', {online: 0});
}

function vps(rig)
{
    rig.file('proc/cpuinfo', cpuinfo(2, {vendor_id: 'AuthenticAMD', 'cpu family': 25, model: 1, 'model name': 'AMD EPYC-Milan Processor', stepping: 1, microcode: '0x1000065', 'cpu MHz': '2445.404', flags: 'fpu aes sse4_2 avx avx2 sha_ni hypervisor'}));
    for (const number of [0, 1]) {
        rig.cpu(number, {'topology/thread_siblings_list': number, 'topology/physical_package_id': 0});
    }
    rig.file('proc/meminfo', 'MemTotal:        4005360 kB\n');
    rig.files('sys/class/dmi/id', {sys_vendor: 'QEMU', product_name: 'Standard PC (Q35 + ICH9, 2009)', product_family: '', bios_vendor: 'SeaBIOS', bios_version: '1.16.3-debian', bios_date: '04/01/2014', chassis_type: 1});
    rig.files('sys/firmware/acpi', {pm_profile: 0});
    rig.pci('0000:00:01.0', '0x030000', '1234:1111', 'bochs-drm');

    const disk = rig.pci('0000:00:05.0', '0x010000', '1af4:1004', 'virtio-pci');
    rig.files(`${disk}/virtio1`, {vendor: '0x1af4', device: '0x0002'});
    rig.disk('vda', `${disk}/virtio1`, {size: 83886080, 'queue/rotational': 1, removable: 0, dev: '252:0', serial: SECRET});
    const net = rig.pci('0000:00:03.0', '0x020000', '1af4:1041', 'virtio-pci');
    rig.link(`${net}/virtio0/driver`, 'sys/bus/virtio/drivers/virtio_net');
    rig.files(`${net}/virtio0/net/eth0`, {operstate: 'up', speed: -1, address: SECRET});
    rig.link(`${net}/virtio0/net/eth0/device`, `${net}/virtio0`);
    rig.link('sys/class/net/eth0', `${net}/virtio0/net/eth0`);
}

function board(rig)
{
    rig.file('proc/cpuinfo', `${cpuinfo(4, {BogoMIPS: '108.00', Features: 'fp asimd evtstrm aes pmull sha1 sha2', 'CPU implementer': '0x41', 'CPU architecture': 8, 'CPU variant': '0x4', 'CPU part': '0xd0b', 'CPU revision': 1})}Revision\t: d04170\nSerial\t\t: ${SECRET}\nModel\t\t: Raspberry Pi 5 Model B Rev 1.0\n`);
    for (const number of [0, 1, 2, 3]) {
        rig.cpu(number, {'topology/thread_siblings_list': number, 'topology/physical_package_id': 0, 'cpufreq/cpuinfo_max_freq': 2400000, 'cpufreq/scaling_driver': 'cpufreq-dt', 'cpufreq/scaling_governor': 'ondemand'});
    }
    rig.file('proc/meminfo', 'MemTotal:        8245440 kB\n');
    rig.file('proc/device-tree/model', 'Raspberry Pi 5 Model B Rev 1.0\u0000');
    rig.file('proc/device-tree/serial-number', `${SECRET}\u0000`);
    rig.files('sys/firmware/devicetree', {base: ''});

    const card = 'sys/devices/platform/axi/axi:gpu';
    rig.link(`${card}/driver`, 'sys/bus/platform/drivers/vc4-drm');
    rig.link('sys/class/drm/card1/device', card);
    rig.files('sys/class/drm/card1-HDMI-A-1', {status: 'connected', modes: '1920x1080'});
    rig.file('sys/class/drm/card1-HDMI-A-1/edid', edid_of('BenQ GW2480'));

    const sd = 'sys/devices/platform/axi/1000fff000.mmc/mmc_host/mmc0/mmc0:aaaa';
    rig.files(sd, {name: 'SD64G', type: 'SD', serial: SECRET, cid: SECRET});
    rig.disk('mmcblk0', sd, {size: 124735488, 'queue/rotational': 0, removable: 0, dev: '179:0'});
    const net = 'sys/devices/platform/axi/1f00100000.ethernet';
    rig.link(`${net}/driver`, 'sys/bus/platform/drivers/macb');
    rig.files(`${net}/net/eth0`, {operstate: 'up', speed: 1000, address: SECRET});
    rig.link(`${net}/net/eth0/device`, net);
    rig.link('sys/class/net/eth0', `${net}/net/eth0`);
}

// As /proc/cpuinfo has it, a block for each thread
function cpuinfo(count, values)
{
    const lines = Object.entries(values).map(v => `${v[0]}\t: ${v[1]}\n`).join('');
    return Array.from({length: count}, (v, i) => `processor\t: ${i}\n${lines}\n`).join('');
}

function module_of(number, slot)
{
    const key = `MEMORY_DEVICE_${number}`;
    return {[`${key}_SIZE`]: 34359738368, [`${key}_TYPE`]: 'DDR5', [`${key}_LOCATOR`]: slot, [`${key}_SPEED_MTS`]: 6000, [`${key}_CONFIGURED_SPEED_MTS`]: 5600, [`${key}_MANUFACTURER`]: 'Kingston', [`${key}_PART_NUMBER`]: 'KF560C36-32    ', [`${key}_SERIAL_NUMBER`]: SECRET};
}

// What a screen says of itself: its name, where it has one, after its serial number
function edid_of(name)
{
    const out = Buffer.alloc(128);
    out.set([0, 0, 0, 0xff, 0], 72);
    out.write(`${SECRET}\n`.padEnd(13), 77, 'latin1');
    if (name !== null) {
        out.set([0, 0, 0, 0xfc, 0], 90);
        out.write(`${name}\n`.padEnd(13).slice(0, 13), 95, 'latin1');
    }
    return out;
}

function usb_plug(rig, place, values)
{
    rig.files(place, values);
    rig.link(`sys/bus/usb/devices/${path.basename(place)}`, place);
}

module.exports = hardware_make;
