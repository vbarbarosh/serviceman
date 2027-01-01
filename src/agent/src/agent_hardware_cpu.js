const agent_hardware_arm_name = require('./agent_hardware_arm_name');
const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const DIR = 'sys/devices/system/cpu';
const CACHES_MAX = 8;
const RE_ARM = /^CPU implementer\s*: (\S+)$[^]*?^CPU part\s*: (\S+)$/gm;

// The instruction sets a program asks for by name, by what the kernel calls each
const SET_BY_FLAG = {
    aes: 'AES',
    sse4_2: 'SSE4.2',
    avx: 'AVX',
    avx2: 'AVX2',
    avx512f: 'AVX-512',
    amx_tile: 'AMX',
    sha_ni: 'SHA',
    neon: 'NEON',
    asimd: 'NEON',
    sha2: 'SHA',
    sve: 'SVE',
    sve2: 'SVE2',
};

// The processor: what it is, its cores, speeds, caches in total, and what it can do
//
//     {model, sockets, cores, threads, cores_fast, cores_small, mhz, mhz_max, l1, l2, l3, family, model_number,
//     stepping, microcode, driver, governor, virtualization, is_virtual, sets: ['AES'], numa_nodes}
async function agent_hardware_cpu(base)
{
    const dir = path.join(base, DIR);
    const names = (await agent_hardware_read.names(dir)).filter(v => /^cpu\d+$/.test(v));
    const [info, cpus, fast, small, nodes, mhz, driver, governor] = await Promise.all([
        agent_hardware_read(path.join(base, 'proc/cpuinfo')),
        Promise.all(names.map(v => cpu_read(path.join(dir, v), Number(v.slice(3))))),
        agent_hardware_read.text(path.join(base, 'sys/devices/cpu_core/cpus')),
        agent_hardware_read.text(path.join(base, 'sys/devices/cpu_atom/cpus')),
        agent_hardware_read.names(path.join(base, 'sys/devices/system/node')),
        mhz_read(dir),
        agent_hardware_read.text(path.join(dir, 'cpu0/cpufreq/scaling_driver')),
        agent_hardware_read.text(path.join(dir, 'cpu0/cpufreq/scaling_governor')),
    ]);
    const text = (info === null) ? '' : info;
    const online = cpus.filter(v => (v.siblings !== null));
    const flags = (/^(?:flags|Features)\s*: (.*)$/m.exec(text) || ['', ''])[1].split(' ');
    const mhz_max = Math.max(0, ...cpus.map(v => v.mhz_max));
    const numa_nodes = nodes.filter(v => /^node\d+$/.test(v)).length;
    return agent_hardware_read.known({
        model: model_of(text),
        sockets: count_of(online.map(v => v.socket)),
        cores: count_of(online.map(v => v.siblings)),
        threads: online.length || (text.match(/^processor\s*:/gm) || []).length || null,
        cores_fast: (small === null) ? null : count_of(online.filter(v => is_listed(fast, v.number)).map(v => v.siblings)),
        cores_small: (small === null) ? null : count_of(online.filter(v => is_listed(small, v.number)).map(v => v.siblings)),

        // A virtual machine is not told the two speeds, and says the one it was given
        mhz: mhz || ((mhz_max === 0) ? Math.round(Number(said_of(text, 'cpu MHz'))) : 0) || null,
        mhz_max: mhz_max || null,
        l1: cache_sum(cpus, 1),
        l2: cache_sum(cpus, 2),
        l3: cache_sum(cpus, 3),
        family: said_of(text, 'cpu family'),
        model_number: said_of(text, 'model'),
        stepping: said_of(text, 'stepping'),
        microcode: said_of(text, 'microcode'),
        driver,
        governor,
        virtualization: virtualization_of(flags),
        is_virtual: flags.includes('hypervisor') || null,
        sets: Array.from(new Set(Object.keys(SET_BY_FLAG).filter(v => flags.includes(v)).map(v => SET_BY_FLAG[v]))),
        numa_nodes: (numa_nodes > 1) ? numa_nodes : null,
    });
}

// The first processor's word for it, null where it has none
function said_of(text, name)
{
    const found = new RegExp(`^${name}\\s*:(.*)$`, 'm').exec(text);
    return (found === null) ? null : agent_hardware_read.clean(found[1]);
}

// Its name; on ARM those of its cores, one a kind
function model_of(text)
{
    const cores = Array.from(text.matchAll(RE_ARM)).map(v => agent_hardware_arm_name(v[1], v[2]));
    return (cores.length === 0) ? said_of(text, 'model name') : Array.from(new Set(cores)).join(' + ');
}

function virtualization_of(flags)
{
    if (flags.includes('vmx')) {
        return 'VT-x';
    }
    return flags.includes('svm') ? 'AMD-V' : null;
}

// One of its threads: the core it is on, by all the threads of that core, the processor, its most speed and
// the caches it is the first to use, so that one shared by several is counted once
async function cpu_read(dir, number)
{
    const siblings = await agent_hardware_read.text(path.join(dir, 'topology/thread_siblings_list'));
    const socket = await agent_hardware_read.text(path.join(dir, 'topology/physical_package_id'));
    const khz_max = await agent_hardware_read.number(path.join(dir, 'cpufreq/cpuinfo_max_freq'));
    const caches = [];
    for (const name of (await agent_hardware_read.names(path.join(dir, 'cache'))).filter(v => v.startsWith('index')).slice(0, CACHES_MAX)) {
        const shared = await agent_hardware_read.text(path.join(dir, 'cache', name, 'shared_cpu_list'));
        if (Number.parseInt(shared, 10) === number) {
            const level = await agent_hardware_read.number(path.join(dir, 'cache', name, 'level'));
            const size = await agent_hardware_read.text(path.join(dir, 'cache', name, 'size'));
            caches.push({level, bytes: Number.parseInt(size, 10)*1024 || 0});
        }
    }
    return {number, siblings, socket, mhz_max: Math.round(khz_max/1000), caches};
}

// What it runs at with every core busy: Intel's driver says it in kHz, AMD's firmware in MHz
async function mhz_read(dir)
{
    const khz = await agent_hardware_read.number(path.join(dir, 'cpu0/cpufreq/base_frequency'));
    return (khz === null) ? await agent_hardware_read.number(path.join(dir, 'cpu0/acpi_cppc/nominal_freq')) : Math.round(khz/1000);
}

function count_of(values)
{
    return new Set(values).size || null;
}

// Whether a list of the kernel's, 0-11,16, has the number
function is_listed(list, number)
{
    return (list !== null) && list.split(',').map(v => v.split('-').map(Number)).some(v => ((v[0] <= number) && (number <= v[v.length - 1])));
}

function cache_sum(cpus, level)
{
    return cpus.flatMap(v => v.caches).filter(v => (v.level === level)).reduce((sum, v) => sum + v.bytes, 0) || null;
}

module.exports = agent_hardware_cpu;
