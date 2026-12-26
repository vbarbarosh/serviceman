import machine_shares from './machine_shares.js';
import size_short from './size_short.js';

// A machine's CPU, Memory and Disk as the facts of a head that is not its own, each with its bar
// and the machine's name: the whole machine's, not one program's; CPU as a share, Memory and Disk
// as the size taken, of how much; none it says no number for, and none while it is away
//
//     remote    a remote of the status: {name, phase, machine: {cpu_busy, mem, disk}}
//     ->        [{label: 'Memory', of: 'server', value: '41 GB', small: 'of 62 GB', whole: true,
//                 share: 0.66}, …]
function machine_facts(remote)
{
    if ((remote === null) || (remote === undefined) || (remote.phase !== 'online') || (remote.machine === null) || (remote.machine === undefined)) {
        return [];
    }
    const shares = machine_shares(remote.machine);
    const mem = remote.machine.mem;
    const disk = remote.machine.disk;
    const out = [];
    if (shares.cpu !== null) {
        out.push({label: 'CPU', of: remote.name, value: percent(shares.cpu), small: '', share: shares.cpu});
    }
    if (shares.memory !== null) {
        out.push({label: 'Memory', of: remote.name, value: size_short(mem.total - mem.free), small: `of ${size_short(mem.total)}`, whole: true, share: shares.memory});
    }
    if (shares.disk !== null) {
        out.push({label: 'Disk', of: remote.name, value: size_short(disk.total - disk.free), small: `of ${size_short(disk.total)}`, whole: true, share: shares.disk});
    }
    return out;
}

function percent(share)
{
    return `${Math.round(share*100)}%`;
}

export default machine_facts;
