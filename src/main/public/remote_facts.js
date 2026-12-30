import chart_newest_of from './chart_newest_of.js';
import clock_of from './clock_of.js';
import machine_shares from './machine_shares.js';
import share_of from './share_of.js';
import size_short from './size_short.js';

// A machine's CPU, Memory and Disk for the bar of its page, from the one reading the bar and
// History share (remote_page reads it once a tick): each the newest point of that reading, the
// number History's chart ends on; Disk as all its disks together, as History's All disks. A value
// the newest points do not say, or say from too long ago, is —. Until the first reading lands, and
// where there is none (an agent before charts), the numbers its agent last said; so of a machine
// away, dim.
//
//     view      a remote of the status: {phase, left_at, machine: {cpu_busy, mem, disk, disks}}
//     charts    the reading: {until, step_ms, points}; null for none; undefined while the first
//               is read
//     ->        [{label: 'Mem', value: '2.8 GB', dim: false, title: 'Memory: 2.8 GB of 8 GB, now'}, …]
function remote_facts(view, charts)
{
    const machine = view.machine;
    if ((machine === null) || (machine === undefined)) {
        return [];
    }
    const online = (view.phase === 'online');
    const now = (online && (charts !== null) && (charts !== undefined)) ? numbers_read(charts) : numbers_said(machine);
    const when = online ? 'now' : ((typeof view.left_at === 'number') ? `at ${clock_of(view.left_at)}, the last it said` : 'the last it said');
    const cpu = (now.cpu === null) ? '—' : `${Math.round(now.cpu*100)}%`;
    return [
        {label: 'CPU', value: cpu, dim: (online === false), title: `CPU: ${cpu}, ${when}`},
        {label: 'Mem', value: size_said(now.mem), dim: (online === false), title: `Memory: ${size_said(now.mem)}${of_said(now.mem_total)}, ${when}`},
        {label: 'Disk', value: size_said(now.disk), dim: (online === false), title: `All its disks together: ${size_said(now.disk)}${of_said(now.disk_total)}, ${when}`},
    ];
}

// The numbers of the newest points of a reading, each null where none says it
function numbers_read(charts)
{
    const cpu = chart_newest_of(charts, v => (share_of(v.cpu, 1) !== null));
    const mem = chart_newest_of(charts, v => (share_of(v.mem, v.mem_total) !== null));
    const disk = chart_newest_of(charts, v => (share_of(v.disk, v.disk_total) !== null));
    return {
        cpu: (cpu === null) ? null : cpu.cpu,
        mem: (mem === null) ? null : mem.mem,
        mem_total: (mem === null) ? null : mem.mem_total,
        disk: (disk === null) ? null : disk.disk,
        disk_total: (disk === null) ? null : disk.disk_total,
    };
}

// The numbers the machine's agent last said in the status; Disk is all its disks together where
// the agent counts them
function numbers_said(machine)
{
    const shares = machine_shares(machine);
    const disks = machine.disks;
    const counted = (disks !== null) && (disks !== undefined) && (disks.total > 0);
    return {
        cpu: shares.cpu,
        mem: (shares.memory === null) ? null : machine.mem.total - machine.mem.free,
        mem_total: machine.mem.total,
        disk: counted ? disks.used : ((shares.disk === null) ? null : machine.disk.total - machine.disk.free),
        disk_total: counted ? disks.total : machine.disk.total,
    };
}

// A size as the bar says it, — for one not said
function size_said(bytes)
{
    return (typeof bytes === 'number') ? size_short(bytes) : '—';
}

function of_said(total)
{
    return (total > 0) ? ` of ${size_short(total)}` : '';
}

export default remote_facts;
