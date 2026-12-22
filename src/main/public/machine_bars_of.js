import format_bytes from './format_bytes.js';
import share_level from './share_level.js';

// A machine's CPU, memory and disk as bars, the same three on Remotes and on Home: how many
// percent of each are taken, how that reads (share_level), and what it comes to in words, for
// who points at it. One the machine says no number for is not in the list (no stats yet,
// servermon silent), and none is while it is away.
//
//     remote    a remote of the status: {phase, machine: {cpu, cpu_busy, load, mem, disk, disks}}
//     ->        [{key: 'memory', label: 'Memory', percent: 61, level: '', text: '9.8GB of 16.0GB used'}, …]
function machine_bars_of(remote)
{
    const machine = remote.machine;
    if ((remote.phase !== 'online') || (machine === null) || (machine === undefined)) {
        return [];
    }
    const out = [];
    // How busy the cores are, as the machine measures it, and how many they are; the load average
    // is beside it, for it counts what waits on disk too and is not a share of the cores
    if ((machine.cpu_busy !== undefined) && (machine.cpu_busy !== null)) {
        const cores = ((machine.cpu === undefined) || (machine.cpu === null) || (machine.cpu.count === undefined)) ? '' : ` of ${machine.cpu.count} ${(machine.cpu.count === 1) ? 'core' : 'cores'}`;
        const load = (machine.load === null) ? '' : ` · load ${machine.load.toFixed(2)}`;
        const percent = Math.round(machine.cpu_busy*100);
        out.push({key: 'cpu', label: 'CPU', percent, level: share_level(percent/100), text: `${percent}% busy${cores}${load}`});
    }
    if ((machine.mem.total > 0) && (machine.mem.free !== null)) {
        const used = machine.mem.total - machine.mem.free;
        const percent = Math.round(used/machine.mem.total*100);
        out.push({key: 'memory', label: 'Memory', percent, level: share_level(percent/100), text: `${format_bytes(used)} of ${format_bytes(machine.mem.total)} used`});
    }
    // Every disk together, the way CPU is every core: used over what there is. An agent that does
    // not count its disks yet is the one it lives on.
    const disks = ((machine.disks === undefined) || (machine.disks === null)) ? disks_from_disk(machine.disk) : machine.disks;
    if ((disks !== null) && (disks.total > 0)) {
        const percent = Math.round(disks.used/disks.total*100);
        const over = (disks.count > 1) ? ` · ${disks.count} disks` : '';
        out.push({key: 'disk', label: 'Disk', percent, level: share_level(percent/100), text: `${format_bytes(disks.used)} of ${format_bytes(disks.total)} used${over}`});
    }
    return out;
}

function disks_from_disk(disk)
{
    if ((disk.total === null) || (disk.free === null)) {
        return null;
    }
    return {count: 1, total: disk.total, used: disk.total - disk.free};
}

export default machine_bars_of;
