const agent_hardware = require('../src/agent/src/agent_hardware');
const assert = require('assert');
const clipboard_stand_in = require('./clipboard_stand_in');
const component_drawn = require('./component_drawn');
const fs = require('fs');
const hardware_make = require('./hardware_make');
const os = require('os');
const path = require('path');
const test = require('node:test');
const {nextTick, reactive} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const HOUR_MS = 3600000;

test('a remote\'s hardware is copied as text, every block and every fact of the card', async function (t) {
    const machine_text_of = await page_file('machine_text_of');
    assert.strictEqual(machine_text_of('desktop', new Date(2027, 0, 1, 17, 4), await blocks_of(t, 'desktop')), `# desktop, 2027-01-01 17:04

## Processor
- Model: Intel(R) Core(TM) i7-14700K
- Cores: 3 · 4 threads · 1 performance, 2 efficient
- Speed: 3.4 GHz · max 5.6 GHz
- Cache: L3 33 MB · L2 4 MB · L1 240 KB
- Instructions: AES, SSE4.2, AVX, AVX2, SHA
- Virtualization: VT-x
- Governor: powersave · intel_pstate
- Family: 6 · model 183 · stepping 1
- Microcode: 0x129

## Memory
- Installed: 64 GB · 63 GB usable
- Module 1: 32 GB · DDR5 · 5600 of 6000 MT/s · Kingston KF560C36-32 · DIMM_A2
- Module 2: 32 GB · DDR5 · 5600 of 6000 MT/s · Kingston KF560C36-32 · DIMM_B2
- Slots: 2 of 4 used · max 192 GB
- ECC: no
- Swap: 8 GB · file
- Swap: 4 GB · zram

## GPU
- Name: NVIDIA GeForce RTX 4070
- Memory: 12 GB
- Driver: nvidia · 570.86.10
- Link: PCIe 4.0 x16 · now PCIe 1.0 x16
- VBIOS: 95.04.31.00.AB
- PCI: 0000:01:00.0 · 10de:2786
- DP-1: DELL U2723QE · 3840x2160
- HDMI-A-1: LG ULTRAWIDE · 2560x1080

## Motherboard
- Board: ASUSTeK COMPUTER INC. ROG STRIX Z790-F GAMING WIFI · Rev 1.xx
- Chassis: desktop
- Chipset: Intel Z790 Chipset LPC/eSPI Controller
- Host bridge: Intel Raptor Lake-S Host Bridge/DRAM Controller
- BIOS: 1801 · American Megatrends Inc. · 11/15/2026
- Boot: UEFI · Secure Boot on
- TPM: 2.0

## Disks
- nvme0n1: Samsung SSD 990 PRO 2TB · 1.8 TB · NVMe · PCIe 4.0 x4 · firmware 4B2QJXD7
- sda: WDC WD40EZAX-00C8UB0 · 3.6 TB · HDD · SATA · firmware 0A82
- sdb: Ultra · 57 GB · USB · firmware 1.00

## Network
- enp5s0: Realtek Semiconductor RTL8125 2.5GbE Controller · r8169 · up · 2.5 Gbit/s

## Sound
- Card 0: HDA Intel PCH · Realtek ALC4080
- Card 1: HDA NVidia

## USB
- 1-7: Logitech USB Receiver · 046d:c52b · 12 Mbit/s
- 2-3: SanDisk Ultra · 0781:5581 · 5 Gbit/s

## PCI
- Host bridge: Intel Raptor Lake-S Host Bridge/DRAM Controller · 8086:a703 · 0000:00:00.0
- USB controller: Intel Raptor Lake USB 3.2 Gen 2x2 (20 Gb/s) XHCI Host Controller · 8086:7a60 · 0000:00:14.0 · xhci_hcd
- ISA bridge: Intel Z790 Chipset LPC/eSPI Controller · 8086:7a04 · 0000:00:1f.0
- Audio device: Intel Raptor Lake High Definition Audio Controller · 8086:7a50 · 0000:00:1f.3 · snd_hda_intel
- GPU: NVIDIA AD104 [GeForce RTX 4070] · 10de:2786 · 0000:01:00.0 · nvidia
- NVMe controller: Samsung Electronics NVMe SSD Controller S4LV008[Pascal] · 144d:a80c · 0000:02:00.0 · nvme
- Ethernet controller: Realtek Semiconductor RTL8125 2.5GbE Controller · 10ec:8125 · 0000:05:00.0 · r8169
`);
});

test('a notebook, a rented server and a Raspberry Pi have the blocks they have something to say in', async function (t) {
    const notebook = await blocks_of(t, 'notebook');
    assert.deepStrictEqual(notebook.map(v => v.title), ['Processor', 'Memory', 'GPU 1', 'GPU 2', 'Motherboard', 'Network', 'Battery', 'USB', 'PCI']);
    assert.deepStrictEqual(lines_of(notebook, 'GPU 1'), ['Name: NVIDIA GA107M [GeForce RTX 3050 Ti Mobile]', 'Power: asleep', 'Driver: nvidia · 570.86.10', 'PCI: 0000:01:00.0 · 10de:25a0']);
    assert.deepStrictEqual(lines_of(notebook, 'Battery'), ['Model: Celxpert L21C4PC1 · Li-poly', 'Health: 91% of new · 73 of 80 Wh', 'Cycles: 127']);
    assert.deepStrictEqual(lines_of(notebook, 'Network'), ['enx…: Realtek USB 10/100/1000 LAN · down', 'wlp4s0: Wi-Fi · rtw89_8852ae · up']);

    const vps = await blocks_of(t, 'vps');
    assert.deepStrictEqual(vps.map(v => v.title), ['Processor', 'Memory', 'GPU', 'Motherboard', 'Disks', 'Network', 'PCI']);
    assert.ok(lines_of(vps, 'Processor').includes('VM: QEMU Standard PC (Q35 + ICH9, 2009)'));
    assert.deepStrictEqual(lines_of(vps, 'GPU'), ['Driver: bochs-drm', 'PCI: 0000:00:01.0 · 1234:1111']);
    assert.deepStrictEqual(lines_of(vps, 'Disks'), ['vda: 40 GB · virtual · virtio']);

    const board = await blocks_of(t, 'board');
    assert.deepStrictEqual(board.map(v => v.title), ['Processor', 'Memory', 'GPU', 'Motherboard', 'Disks', 'Network']);
    assert.deepStrictEqual(lines_of(board, 'Motherboard'), ['Computer: Raspberry Pi 5 Model B Rev 1.0']);
    assert.deepStrictEqual(lines_of(board, 'Disks'), ['mmcblk0: SD64G · 59 GB · SD card']);
});

test('a raid that misses a disk says it first, in red; a part not read makes no fact', async function () {
    const machine_facts_of = await page_file('machine_facts_of');
    const said = machine_facts_of({
        cpu: {model: 'AMD EPYC 9654', sockets: 2, numa_nodes: 8},
        memory: {total: 1000*1024*1024, modules: [{bytes: 1024*1024*1024, mts: 3200}], has_ecc: true},
        raids: [{name: 'md0', level: 'raid1', disks: ['sda1'], missing: 1}, {name: 'md1', level: 'raid6', disks: ['sdb1', 'sdc1'], missing: 0}],
        gpus: [{driver: 'simpledrm', link: {speed: 16, width: 8}}],
    });
    assert.deepStrictEqual(lines_of(said, 'Processor'), ['Model: AMD EPYC 9654', 'Sockets: 2', 'NUMA nodes: 8']);
    assert.deepStrictEqual(lines_of(said, 'Memory'), ['Installed: 1 GB · 1000 MB usable', 'Module 1: 1 GB · 3200 MT/s', 'ECC: yes']);
    assert.deepStrictEqual(lines_of(said, 'GPU'), ['Driver: simpledrm', 'Link: PCIe 4.0 x8']);
    assert.deepStrictEqual(said.find(v => (v.title === 'Disks')).facts, [
        {label: 'md0', value: '1 disk missing', more: ['raid1', 'sda1'], is_bad: true},
        {label: 'md1', value: 'raid6', more: ['sdb1, sdc1']},
    ]);
    for (const nothing of [{}, {cpu: null, gpus: 'none', disks: [null, 7], usb: {}}]) {
        assert.deepStrictEqual(machine_facts_of(nothing), []);
    }
});

// One away lost three facts, and those after them moved into their places
test('System says what every agent says with its beats, and a dash for what moves of a remote that is away', async function () {
    const machine_system_facts_of = await page_file('machine_system_facts_of');
    const now = new Date(2027, 0, 1, 12).getTime();
    const machine = machine_of({os: 'Ubuntu 24.04.1 LTS', platform: 'Linux 6.8.0', uptime_ms: 50*HOUR_MS, temperature: {c: 48, of: 'CPU'}, battery: {percent: 83, status: 'charging'}});
    const still = ['Docker: docker 28.0.0'];
    assert.deepStrictEqual(facts_said(machine_system_facts_of({name: 'laptop', phase: 'online', machine}, now)), ['System: Ubuntu 24.04.1 LTS', 'Kernel: Linux 6.8.0', 'Arch: x64', 'Uptime: 2d 2h · since 30 December', 'Temperature: 48°C · CPU', 'Battery: 83% · charging', ...still]);
    assert.deepStrictEqual(facts_said(machine_system_facts_of({name: 'laptop', phase: 'offline', machine}, now)), ['System: Ubuntu 24.04.1 LTS', 'Kernel: Linux 6.8.0', 'Arch: x64', 'Uptime: — · \u00a0', 'Temperature: — · \u00a0', 'Battery: — · \u00a0', ...still]);
    const bare = machine_system_facts_of({name: 'laptop', phase: 'online', machine: machine_of({os: null, docker: null, uptime_ms: null})}, now);
    assert.deepStrictEqual(facts_said(bare), ['System: linux', 'Arch: x64', 'Docker: none']);
    assert.deepStrictEqual(bare[2].is_bad, true);
    const named = machine_system_facts_of({name: 'vps1', phase: 'offline', machine}, now);
    assert.deepStrictEqual(facts_said(named)[3], 'Hostname: laptop', 'said where the name does not say it');
});

test('Addresses has each address on a line of its own, named by the network it is on', async function () {
    const machine_address_facts_of = await page_file('machine_address_facts_of');
    const machine = machine_of({tailnet: {name: 'laptop.tail1234.ts.net', ip: '100.64.0.20'}, addresses: ['192.0.2.7', '100.64.0.20', '192.168.1.20', 'fe80::1', 'fd00::20', '2001:db8::7']});
    assert.deepStrictEqual(facts_said(machine_address_facts_of(machine)), [
        'Tailnet name: laptop.tail1234.ts.net',
        'Tailnet: 100.64.0.20',
        'LAN: 192.168.1.20',
        'LAN: fd00::20',
        'Link-local: fe80::1',
        'Public: 192.0.2.7',
        'Public: 2001:db8::7',
    ]);
    assert.deepStrictEqual(machine_address_facts_of(machine_of({addresses: null})), []);
});

test('the card shows System at once, its hardware under it when it comes, and the long lists folded', async function (t) {
    const page = await card_open(t);
    assert.deepStrictEqual(titles_of(page), ['System']);
    assert.match(page.root.text(), /Loading…/);
    assert.deepStrictEqual(page.asked.map(v => v.url), ['/api/v1/remotes/laptop/hardware']);
    await page.answer(200, hardware_small({away: false}));
    assert.deepStrictEqual(titles_of(page), ['System', 'Processor', 'USB1', 'PCI2']);
    assert.doesNotMatch(page.root.text(), /Loading…|Logitech/);

    const fold = page.root.find_class('ov-block-fold')[0];
    page.event(fold, 'click');
    await nextTick();
    assert.match(page.root.text(), /1-7Logitech USB Receiver046d:c52b/);
    assert.strictEqual(fold.props['aria-expanded'], true);

    // A beat of the remote asks nothing, and what was opened stays open
    page.props.view = Object.assign({}, page.props.view, {machine: machine_of({uptime_ms: 51*HOUR_MS})});
    await nextTick();
    assert.match(page.root.text(), /2d 3h/);
    assert.match(page.root.text(), /Logitech/);
    assert.strictEqual(page.asked.length, 1);
});

test('the button copies the whole card, its folded lists and its devices as they stand, and says so', async function (t) {
    const page = await card_open(t, {devices: {'/dev/kvm': 'closed', gpu: 'open'}, gpu_nodes: {'/dev/dri/renderD128': 'open'}});
    await page.answer(200, hardware_small({away: false}));
    const copied = [];
    const button = page.root.find_class('ov-card-action')[0].find('button');
    let is_refused = false;
    clipboard_stand_in(t, async function (text) {
        if (is_refused) {
            throw new Error('not allowed');
        }
        copied.push(text);
    });
    assert.strictEqual(button.text(), 'Copy');
    page.event(button, 'click');
    await settled();
    assert.strictEqual(button.text(), 'Copied');
    assert.match(copied[0], /^# My laptop, \d{4}-\d\d-\d\d \d\d:\d\d\n\n## System\n- System: Ubuntu 24\.04\.1 LTS\n/);
    assert.match(copied[0], /\n- Virtualization: \/dev\/kvm disabled\n- GPU: \/dev\/dri\/renderD128 enabled\n\n## Processor\n- Model: AMD Ryzen 7 7700\n\n## USB\n- 1-7: Logitech USB Receiver · 046d:c52b\n\n## PCI\n- GPU: /);
    for (const line of copied[0].split('\n').filter(v => /^- (Virtualization|GPU): \/dev/.test(v))) {
        assert.ok(page.root.text().includes(line.slice(line.indexOf('/dev'))), `the card says it too: ${line}`);
    }

    is_refused = true;
    page.event(button, 'click');
    await settled();
    assert.strictEqual(button.text(), 'Failed');
});

// The words of a device that is not there are in the page with the device in a mono face, and in the
// text without: the same words
test('a device that is none is said the same on the card and in the text', async function (t) {
    const device_fact_of = await page_file('device_fact_of');
    const page = await card_open(t, {devices: {gpu: 'none'}});
    for (const device of ['/dev/kvm', 'gpu']) {
        const fact = device_fact_of(page.props.view.machine, device);
        assert.ok(page.root.text().includes(`${fact.label}${fact.value}`), fact.value);
    }
    assert.strictEqual(device_fact_of(machine_of({docker: null, devices: {gpu: 'none'}}), 'gpu'), null, 'no containers, no devices for them');
    assert.strictEqual(device_fact_of(machine_of({devices: null}), 'gpu'), null, 'an agent too old to say');
});

// Alone it has no node to be said by, and the line of the card is still not empty
test('the button copies an NVIDIA card as the card says it, alone and beside another', async function (t) {
    const copied = [];
    clipboard_stand_in(t, async v => copied.push(v));
    for (const [gpu_nodes, nvidia_lacks, line] of [
        [{'nvidia.com/gpu=all': 'open'}, '', 'nvidia.com/gpu=all Available'],
        [{'nvidia.com/gpu=all': 'closed'}, 'toolkit', 'nvidia.com/gpu=all NVIDIA Container Toolkit missing'],
        [{'/dev/dri/renderD128': 'open', 'nvidia.com/gpu=all': 'closed'}, 'file', '/dev/dri/renderD128 enabled · nvidia.com/gpu=all CDI file outdated'],
        [{'/dev/dri/renderD128': 'closed', '/dev/kfd': 'open', 'nvidia.com/gpu=all': 'open'}, '', '/dev/dri/renderD128 disabled · nvidia.com/gpu=all Available'],
    ]) {
        const gpu = Object.values(gpu_nodes).includes('open') ? 'open' : 'closed';
        const page = await card_open(t, {devices: {gpu}, gpu_nodes, nvidia_lacks});
        page.event(page.root.find_class('ov-card-action')[0].find('button'), 'click');
        await settled();
        assert.deepStrictEqual(copied.pop().split('\n').filter(v => v.startsWith('- GPU:')), [`- GPU: ${line}`]);
        for (const part of line.split(' · ')) {
            assert.ok(page.root.text().includes(part), `the card says it too: ${part}`);
        }
    }
});

test('an older agent is not asked; its line leads to Configure, and once updated it is asked', async function (t) {
    const page = await card_open(t, {can: ['uptime']});
    assert.strictEqual(page.asked.length, 0);
    assert.match(page.root.text(), /Agent too old Update/);
    page.event(page.root.find_all('button').find(v => (v.text() === 'Update')), 'click');
    assert.deepStrictEqual(page.tabs, ['configure']);

    page.props.view = Object.assign({}, page.props.view, {machine: machine_of()});
    await nextTick();
    assert.strictEqual(page.asked.length, 1);
    await page.answer(200, hardware_small({away: false}));
    assert.deepStrictEqual(titles_of(page), ['System', 'Processor', 'USB1', 'PCI2']);
});

test('a remote away keeps its last answer, and is asked again once it is back', async function (t) {
    const page = await card_open(t, {}, 'offline');
    await page.answer(409, {error: 'laptop is not connected, and its hardware is read on it'});
    assert.match(page.root.text(), /laptop is not connected/);
    assert.doesNotMatch(page.root.text(), /Retry/, 'nothing to try: it is asked when it is back');

    page.props.view = Object.assign({}, page.props.view, {phase: 'online'});
    await nextTick();
    await page.answer(200, hardware_small({away: false}));
    page.props.view = Object.assign({}, page.props.view, {phase: 'offline'});
    await nextTick();
    assert.deepStrictEqual([titles_of(page), page.asked.length], [['System', 'Processor', 'USB1', 'PCI2'], 2]);
});

test('a failure says its reason and is tried again; what was read before stays', async function (t) {
    const page = await card_open(t);
    await page.answer(502, {error: 'laptop: no answer to hardware within 15000 ms'});
    assert.match(page.root.text(), /no answer to hardware within 15000 ms\s*Retry/);
    page.event(page.root.find_all('button').find(v => (v.text() === 'Retry')), 'click');
    await nextTick();
    assert.match(page.root.text(), /Loading…/);
    await page.answer(200, hardware_small({away: false}));
    assert.doesNotMatch(page.root.text(), /Retry|no answer/);

    for (const phase of ['offline', 'online']) {
        page.props.view = Object.assign({}, page.props.view, {phase});
        await nextTick();
    }
    await page.answer(502, {error: 'out of files'});
    assert.match(page.root.text(), /out of files\s*Retry/);
    assert.ok(titles_of(page).includes('Processor'));
});

test('only the last answer asked for is shown, whichever comes first', async function (t) {
    const page = await card_open(t, {}, 'offline');
    page.props.view = Object.assign({}, page.props.view, {phase: 'online'});
    await nextTick();
    await page.answer(409, {error: 'laptop is not connected, and its hardware is read on it'});
    assert.match(page.root.text(), /Loading…/);
    await page.answer(200, hardware_small({away: false}));
    assert.deepStrictEqual(titles_of(page), ['System', 'Processor', 'USB1', 'PCI2']);
});

// The page turns to another remote while the answer of the first is on its way: it is nobody's
test('an answer that comes after the page turned to another remote is not shown on its card', async function (t) {
    const page = await card_open(t);
    page.props.view = {name: 'server', title: null, phase: 'online', agent_version: '1.40.1', error: null, unanswered: null, machine: machine_of({hostname: 'server'})};
    await nextTick();
    assert.deepStrictEqual(page.asked.map(v => v.url), ['/api/v1/remotes/laptop/hardware', '/api/v1/remotes/server/hardware']);
    await page.answer(200, hardware_small({away: false}));
    assert.deepStrictEqual(titles_of(page), ['System'], 'the laptop\'s');
    await page.answer(200, {cpu: {model: 'AMD EPYC 9654'}, away: false});
    assert.deepStrictEqual(titles_of(page), ['System', 'Processor']);
    assert.match(page.root.text(), /AMD EPYC 9654/);
});

async function page_file(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// The blocks of a remote of hardware_make, as its card has them
async function blocks_of(t, name)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'machine-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const said = await agent_hardware(hardware_make(dir, name));
    return (await page_file('machine_facts_of'))(said);
}

function lines_of(blocks, title)
{
    return facts_said(blocks.find(v => (v.title === title)).facts);
}

function facts_said(facts)
{
    return facts.map(v => `${v.label}: ${[v.value].concat(v.more).join(' · ')}`);
}

function machine_of(more)
{
    return Object.assign({hostname: 'laptop', os: 'Ubuntu 24.04.1 LTS', platform: 'linux', arch: 'x64', uptime_ms: 50*HOUR_MS, temperature: null, battery: null, tailnet: null, addresses: [], docker: 'docker 28.0.0', servermon: null, user: 'user', devices: {gpu: 'none'}, can: ['uptime', 'hardware']}, more);
}

function hardware_small(more)
{
    return Object.assign({cpu: {model: 'AMD Ryzen 7 7700'}, usb: [{port: '1-7', id: '046d:c52b', name: 'Logitech USB Receiver'}], pci: [{slot: '0000:01:00.0', id: '10de:2786', kind: 'GPU'}, {slot: '0000:02:00.0', id: '144d:a80c', kind: 'NVMe controller'}]}, more);
}

// The Overview of laptop with its card drawn, its charts left out. `asked` has each request for hardware,
// `answer` the first of them that waits, and `props.view` is the remote as the next beat has it
async function card_open(t, machine, phase = 'online')
{
    const remote_overview = await page_file('remote_overview');
    const overview = Object.assign({}, remote_overview, {components: Object.assign({}, remote_overview.components, {'remote-charts': {template: '<i/>'}})});
    const asked = [];
    const tabs = [];
    function fetch_stand_in(url) {
        return new Promise(v => asked.push({url, resolve: v}));
    }

    const props = reactive({
        view: {name: 'laptop', title: 'My laptop', phase, agent_version: '1.40.1', error: null, unanswered: null, machine: machine_of(machine)},
        charts: null,
        onTab: v => tabs.push(v),
    });
    t.mock.method(globalThis, 'fetch', fetch_stand_in);
    const page = component_drawn(overview, props);
    t.after(page.close);

    async function answer(status, body) {
        asked.find(v => (v.is_done !== true)).resolve({ok: (status === 200), status, json: async () => body});
        asked.find(v => (v.is_done !== true)).is_done = true;
        await settled();
    }
    return Object.assign(page, {asked, tabs, props, answer});
}

function titles_of(page)
{
    return page.root.find_all('h3').map(v => v.text());
}

// What was answered is read and drawn
async function settled()
{
    await new Promise(v => setImmediate(v));
    await nextTick();
}
