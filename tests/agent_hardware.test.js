const agent_hardware = require('../src/agent/src/agent_hardware');
const agent_hardware_arm_name = require('../src/agent/src/agent_hardware_arm_name');
const agent_hardware_named = require('../src/agent/src/agent_hardware_named');
const agent_hardware_pci_class = require('../src/agent/src/agent_hardware_pci_class');
const agent_hardware_pci_names = require('../src/agent/src/agent_hardware_pci_names');
const agent_hardware_read = require('../src/agent/src/agent_hardware_read');
const assert = require('assert');
const fs = require('fs');
const hardware_make = require('./hardware_make');
const os = require('os');
const path = require('path');
const test = require('node:test');
const zlib = require('zlib');

const GB = 1024*1024*1024;

// What has to be asked of a card, and so wakes one that sleeps
const RE_WAKES = /hwmon|_link_|gpu_busy|\/config$|\/information$/;

test('a desktop says its processor, its memory, its card and its board', async function (t) {
    const said = await agent_hardware(hardware_make(dir_make(t), 'desktop'));
    assert.deepStrictEqual(said.cpu, {
        model: 'Intel(R) Core(TM) i7-14700K',
        sockets: 1,
        cores: 3,
        threads: 4,
        cores_fast: 1,
        cores_small: 2,
        mhz: 3400,
        mhz_max: 5600,
        l1: 3*80*1024,
        l2: 2*2048*1024,
        l3: 33792*1024,
        family: '6',
        model_number: '183',
        stepping: '1',
        microcode: '0x129',
        driver: 'intel_pstate',
        governor: 'powersave',
        virtualization: 'VT-x',
        sets: ['AES', 'SSE4.2', 'AVX', 'AVX2', 'SHA'],
    });
    const dimm = {bytes: 32*GB, kind: 'DDR5', mts: 5600, mts_made_for: 6000, maker: 'Kingston', part: 'KF560C36-32'};
    assert.deepStrictEqual(said.memory, {
        total: 65621440*1024,
        modules: [Object.assign({slot: 'DIMM_A2'}, dimm), Object.assign({slot: 'DIMM_B2'}, dimm)],
        slots: 4,
        bytes_max: 192*GB,
        has_ecc: false,
        swaps: [{kind: 'file', bytes: 8388604*1024}, {kind: 'zram', bytes: 4194300*1024}],
    });
    assert.deepStrictEqual(said.gpus, [{
        slot: '0000:01:00.0',
        id: '10de:2786',
        name: 'NVIDIA GeForce RTX 4070',
        driver: 'nvidia',
        driver_version: '570.86.10',
        vram: 12282*1024*1024,
        vbios: '95.04.31.00.AB',
        link: {speed: 2.5, width: 16, speed_max: 16, width_max: 16},
        screens: [{connector: 'DP-1', name: 'DELL U2723QE', resolution: '3840x2160'}, {connector: 'HDMI-A-1', name: 'LG ULTRAWIDE', resolution: '2560x1080'}],
    }]);
    assert.deepStrictEqual(said.board, {
        vendor: 'ASUS',
        board_vendor: 'ASUSTeK COMPUTER INC.',
        board: 'ROG STRIX Z790-F GAMING WIFI',
        board_version: 'Rev 1.xx',
        chipset: 'Intel Z790 Chipset LPC/eSPI Controller',
        host_bridge: 'Intel Raptor Lake-S Host Bridge/DRAM Controller',
        bios_vendor: 'American Megatrends Inc.',
        bios: '1801',
        bios_date: '11/15/2026',
        boot: 'UEFI',
        is_secure_boot: true,
        tpm: '2.0',
        chassis: 'desktop',
    }, 'a maker\'s placeholders are no names');
});

test('a desktop says its disks, its network card, its sound, its USB and its PCI', async function (t) {
    const said = await agent_hardware(hardware_make(dir_make(t), 'desktop'));
    assert.deepStrictEqual(said.disks, [
        {name: 'nvme0n1', model: 'Samsung SSD 990 PRO 2TB', bytes: 3907029168*512, kind: 'NVMe', way: 'NVMe', firmware: '4B2QJXD7', link: {speed: 16, width: 4, speed_max: 16, width_max: 4}},
        {name: 'sda', model: 'WDC WD40EZAX-00C8UB0', bytes: 7814037168*512, kind: 'HDD', way: 'SATA', firmware: '0A82'},
        {name: 'sdb', model: 'Ultra', bytes: 120176640*512, way: 'USB', firmware: '1.00'},
    ], 'the model udev has whole; of a stick that says it turns nothing is said; no loop');
    assert.deepStrictEqual(said.networks, [{name: 'enp5s0', card: 'Realtek Semiconductor RTL8125 2.5GbE Controller', driver: 'r8169', state: 'up', mbits: 2500}]);
    assert.deepStrictEqual(said.sounds, [{number: 0, name: 'HDA Intel PCH', chips: ['Realtek ALC4080']}, {number: 1, name: 'HDA NVidia', chips: []}]);
    assert.deepStrictEqual(said.batteries, []);
    assert.deepStrictEqual(said.usb, [
        {port: '1-7', id: '046d:c52b', name: 'Logitech USB Receiver', mbits: 12},
        {port: '2-3', id: '0781:5581', name: 'SanDisk Ultra', mbits: 5000},
    ]);
    assert.deepStrictEqual(said.pci.map(v => `${v.slot} ${v.kind}: ${v.name}`), [
        '0000:00:00.0 Host bridge: Intel Raptor Lake-S Host Bridge/DRAM Controller',
        '0000:00:14.0 USB controller: Intel Raptor Lake USB 3.2 Gen 2x2 (20 Gb/s) XHCI Host Controller',
        '0000:00:1f.0 ISA bridge: Intel Z790 Chipset LPC/eSPI Controller',
        '0000:00:1f.3 Audio device: Intel Raptor Lake High Definition Audio Controller',
        '0000:01:00.0 Video card: NVIDIA AD104 [GeForce RTX 4070]',
        '0000:02:00.0 NVMe controller: Samsung Electronics NVMe SSD Controller S4LV008[Pascal]',
        '0000:05:00.0 Ethernet controller: Realtek Semiconductor RTL8125 2.5GbE Controller',
    ]);
    assert.deepStrictEqual(said.pci[4], {slot: '0000:01:00.0', id: '10de:2786', kind: 'Video card', name: 'NVIDIA AD104 [GeForce RTX 4070]', driver: 'nvidia'});
});

test('a notebook\'s second card that sleeps is told without being woken', async function (t) {
    const dir = hardware_make(dir_make(t), 'notebook');
    const asked = files_asked(t);
    const said = await agent_hardware(dir);
    assert.deepStrictEqual(said.gpus, [
        {slot: '0000:01:00.0', id: '10de:25a0', name: 'NVIDIA GA107M [GeForce RTX 3050 Ti Mobile]', driver: 'nvidia', driver_version: '570.86.10', is_asleep: true, screens: []},
        {slot: '0000:05:00.0', id: '1002:1681', name: 'AMD/ATI Rembrandt [Radeon 680M]', driver: 'amdgpu', vram: 512*1024*1024, shared: 7975469056, vbios: '113-REMBRANDT-037', link: {speed: 16, width: 16, speed_max: 16, width_max: 16}, screens: [{connector: 'eDP-1', resolution: '2560x1600'}]},
    ]);
    const of_card = asked.filter(v => v.includes('0000:01:00.0'));
    assert.ok(of_card.length > 4, 'what the kernel keeps of it is read');
    assert.deepStrictEqual(of_card.filter(v => RE_WAKES.test(v)), []);
    assert.ok(asked.some(v => v.includes('0000:05:00.0/current_link_speed')), 'the trap sees what is asked of the one awake');
    assert.strictEqual(fs.existsSync(path.join(dir, 'usr/bin/woken')), false, 'nvidia-smi looks at every card, and was not started');
});

test('a notebook says its battery, its wifi, and its bluetooth by udev\'s words', async function (t) {
    const said = await agent_hardware(hardware_make(dir_make(t), 'notebook'));
    assert.deepStrictEqual(said.batteries, [{maker: 'Celxpert', model: 'L21C4PC1', technology: 'Li-poly', percent: 83, status: 'Discharging', health: 91, wh: 73, wh_made_for: 80, cycles: 127}]);
    assert.deepStrictEqual(said.networks, [
        {name: 'enx…', card: 'Realtek USB 10/100/1000 LAN', state: 'down'},
        {name: 'wlp4s0', driver: 'rtw89_8852ae', is_wifi: true, state: 'up'},
    ], 'an address in a name stays there; nothing names the wifi card');
    assert.deepStrictEqual(said.usb.map(v => v.name), ['Realtek Semiconductor Corp. Bluetooth Radio', 'Realtek USB 10/100/1000 LAN']);
    assert.deepStrictEqual([said.cpu.mhz, said.cpu.mhz_max, said.cpu.virtualization, said.cpu.cores, said.cpu.threads], [3200, 4785, 'AMD-V', 1, 2]);
    assert.deepStrictEqual(said.memory, {total: 15577088*1024, modules: [], swaps: []});
    assert.deepStrictEqual(said.board, {vendor: 'LENOVO', product: '82RB', family: 'Legion 5 15ARH7H', board_vendor: 'LENOVO', board: 'LNVNB161216', bios_vendor: 'LENOVO', bios: 'K9CN42WW', bios_date: '03/20/2026', boot: 'UEFI', chassis: 'notebook'});
});

test('a rented virtual machine says that it is one', async function (t) {
    const said = await agent_hardware(hardware_make(dir_make(t), 'vps'));
    assert.deepStrictEqual(said.cpu, {model: 'AMD EPYC-Milan Processor', sockets: 1, cores: 2, threads: 2, mhz: 2445, family: '25', model_number: '1', stepping: '1', microcode: '0x1000065', is_virtual: true, sets: ['AES', 'SSE4.2', 'AVX', 'AVX2', 'SHA']});
    assert.deepStrictEqual(said.memory, {total: 4005360*1024, modules: [], swaps: []});
    assert.deepStrictEqual(said.board, {vendor: 'QEMU', product: 'Standard PC (Q35 + ICH9, 2009)', bios_vendor: 'SeaBIOS', bios: '1.16.3-debian', bios_date: '04/01/2014', boot: 'legacy BIOS'});
    assert.deepStrictEqual(said.disks, [{name: 'vda', bytes: 40*GB, kind: 'virtual', way: 'virtio'}]);
    assert.deepStrictEqual(said.networks, [{name: 'eth0', driver: 'virtio_net', state: 'up'}]);
    assert.deepStrictEqual(said.gpus, [{slot: '0000:00:01.0', id: '1234:1111', driver: 'bochs-drm', screens: []}], 'nothing here names a PCI device: its ids do');
});

test('a Raspberry Pi says its cores by name, and has no PCI and no BIOS', async function (t) {
    const said = await agent_hardware(hardware_make(dir_make(t), 'board'));
    assert.deepStrictEqual(said.cpu, {model: 'Cortex-A76', sockets: 1, cores: 4, threads: 4, mhz_max: 2400, driver: 'cpufreq-dt', governor: 'ondemand', sets: ['AES', 'NEON', 'SHA']});
    assert.deepStrictEqual(said.board, {product: 'Raspberry Pi 5 Model B Rev 1.0'});
    assert.deepStrictEqual(said.gpus, [{driver: 'vc4-drm', screens: [{connector: 'HDMI-A-1', name: 'BenQ GW2480', resolution: '1920x1080'}]}]);
    assert.deepStrictEqual(said.disks, [{name: 'mmcblk0', model: 'SD64G', bytes: 124735488*512, kind: 'SD card', way: 'SD'}]);
    assert.deepStrictEqual(said.networks, [{name: 'eth0', driver: 'macb', state: 'up', mbits: 1000}]);
    assert.deepStrictEqual(said.pci, []);
});

test('a machine that says nothing has every part, empty', async function (t) {
    const said = await agent_hardware(hardware_make(dir_make(t), 'empty'));
    assert.deepStrictEqual(said, {cpu: {sets: []}, memory: {modules: [], swaps: []}, gpus: [], board: {}, disks: [], raids: [], networks: [], sounds: [], batteries: [], usb: [], pci: []});
});

test('no serial number and no address leaves the machine', async function (t) {
    for (const name of ['desktop', 'notebook', 'vps', 'board']) {
        const said = JSON.stringify(await agent_hardware(hardware_make(dir_make(t), name)));
        assert.strictEqual(said.includes(hardware_make.SECRET), false, name);
        assert.doesNotMatch(said, /0200c0a80001|home\/user/, name);
    }
});

// The driver of the card is there and its program is not, or says nothing of use
test('an NVIDIA card is named by its driver where nvidia-smi does not answer', async function (t) {
    const dir = hardware_make(dir_make(t), 'desktop');
    for (const text of ['#!/bin/sh\nexit 9\n', '#!/bin/sh\necho "no, such, card"\n', '#!/bin/sh\necho "00000000:01:00.0, [N/A], [N/A], [N/A], [N/A]"\n', null]) {
        fs.rmSync(path.join(dir, 'usr/bin/nvidia-smi'));
        if (text !== null) {
            fs.writeFileSync(path.join(dir, 'usr/bin/nvidia-smi'), text, {mode: 0o755});
        }
        const [card] = (await agent_hardware(dir)).gpus;
        assert.match(card.name, /GeForce RTX 4070/, String(text));
        assert.deepStrictEqual([card.vram, card.driver_version], [undefined, undefined], String(text));
        fs.writeFileSync(path.join(dir, 'usr/bin/nvidia-smi'), '');
    }
});

test('a raid says its disks and how many are missing', async function (t) {
    const dir = dir_make(t);
    files_write(dir, {'sys/block/md0/size': '2048\n', 'sys/block/md0/md/level': 'raid1\n', 'sys/block/md0/md/degraded': '1\n', 'sys/block/md0/slaves/sda1/size': '2048\n'});
    const said = await agent_hardware(dir);
    assert.deepStrictEqual([said.raids, said.disks], [[{name: 'md0', level: 'raid1', bytes: 1024*1024, disks: ['sda1'], missing: 1}], []]);
});

test('memory that is watched for its errors has ECC, and so has a table that says it', async function (t) {
    const table = 'E:MEMORY_ARRAY_NUM_DEVICES=1\nE:MEMORY_DEVICE_0_SIZE=1024\nE:MEMORY_DEVICE_0_MANUFACTURER=Unknown\n';
    for (const [kind, watched, has_ecc] of [['Multi-bit ECC', false, true], ['None', true, true], ['None', false, false]]) {
        const dir = dir_make(t);
        files_write(dir, {'run/udev/data/+dmi:id': `${table}E:MEMORY_ARRAY_EC_TYPE=${kind}\n`});
        if (watched) {
            files_write(dir, {'sys/devices/system/edac/mc/mc0/ce_count': '0\n'});
        }
        const {memory} = await agent_hardware(dir);
        assert.deepStrictEqual([memory.has_ecc, memory.modules], [has_ecc, [{bytes: 1024}]], `${kind} ${watched}`);
    }
});

// Two processors, two slots at each: the count is of one of them, and so is the most it takes
test('a server\'s modules are all told, at whichever processor they are', async function (t) {
    const dir = dir_make(t);
    const slots = ['P1_A1', 'P1_B1', 'P2_A1', 'P2_B1'].map((v, i) => `E:MEMORY_DEVICE_${i}_LOCATOR=${v}\n`).join('');
    files_write(dir, {'run/udev/data/+dmi:id': `E:MEMORY_ARRAY_NUM_DEVICES=2\nE:MEMORY_ARRAY_MAX_CAPACITY=4096\n${slots}E:MEMORY_DEVICE_0_SIZE=1024\nE:MEMORY_DEVICE_2_SIZE=1024\n`});
    assert.deepStrictEqual((await agent_hardware(dir)).memory, {modules: [{slot: 'P1_A1', bytes: 1024}, {slot: 'P2_A1', bytes: 1024}], slots: 4, swaps: []});
});

test('PCI names come from a packed list too, and the list is read once', async function (t) {
    const dir = dir_make(t);
    const list = zlib.gzipSync('1022  Advanced Micro Devices, Inc. [AMD]\n\t790e  FCH LPC Bridge\n');
    files_write(dir, {'usr/share/hwdata/pci.ids.gz': list});
    const bridge = {slot: '0000:00:14.3', vendor: '1022', device: '790e'};
    const unknown = {slot: '0000:00:14.4', vendor: '1022', device: 'ffff'};
    const stranger = {slot: '0000:00:14.5', vendor: 'abcd', device: '0001'};
    assert.deepStrictEqual(await agent_hardware_pci_names(dir, [bridge, unknown, stranger]), ['AMD FCH LPC Bridge', 'AMD device ffff', null]);
    fs.rmSync(path.join(dir, 'usr'), {recursive: true});
    assert.deepStrictEqual(await agent_hardware_pci_names(dir, [stranger, bridge]), [null, 'AMD FCH LPC Bridge']);
});

test('a device\'s own words are made fit to show and to paste', function () {
    assert.strictEqual(agent_hardware_read.clean(' DELL\u0000\u001b[31m\u202eU27   Q\n'), 'DELL [31m U27 Q');
    assert.strictEqual(agent_hardware_read.clean('x'.repeat(4096)).length, 200);
    assert.deepStrictEqual(['\u0000\n', '', null].map(agent_hardware_read.clean), [null, null, null]);
    for (const placeholder of ['To Be Filled By O.E.M.', 'Default string', 'System Product Name', 'None', 'Not Specified', '0000', 'x.x', '  ', null]) {
        assert.strictEqual(agent_hardware_named(placeholder), null, String(placeholder));
    }
    assert.strictEqual(agent_hardware_named('PRIME X670-P\n'), 'PRIME X670-P');
});

test('what is not in a table is said by its numbers, or plainly', function () {
    assert.strictEqual(agent_hardware_arm_name('0xc0', '0xac3'), 'Ampere-1');
    assert.strictEqual(agent_hardware_arm_name('0x42', '0x516'), 'implementer 0x42, part 0x516');
    assert.deepStrictEqual(['0x010802', '0x028000', '0xff0000', null].map(agent_hardware_pci_class), ['NVMe controller', 'Network controller', 'Device', 'Device']);
});

function dir_make(t)
{
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'hardware-'));
    t.after(() => fs.rmSync(out, {recursive: true, force: true}));
    return out;
}

// Every file and folder read from here on
function files_asked(t)
{
    const out = [];
    for (const name of ['readFile', 'readdir', 'readlink']) {
        const real = fs.promises[name];
        t.mock.method(fs.promises, name, function (file, ...rest) {
            out.push(file);
            return real.call(fs.promises, file, ...rest);
        });
    }
    return out;
}

function files_write(dir, files)
{
    for (const [file, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true});
        fs.writeFileSync(path.join(dir, file), text);
    }
}
