const fs = require('fs');

// What a program run in an image may be given of its machine beside its folder: the processor's
// virtualization, for a phone or a computer emulated in it. A device that reaches the machine's
// disks, memory or screen is no matter of an app's.
const DEVICES = ['/dev/kvm'];

// What opening a device says where the machine has none: no such file, or one with no driver behind
const NOTHING = ['ENOENT', 'ENODEV', 'ENXIO'];

// What `docker run` is told for a program to open these devices. `--device` alone puts one in the
// container; it opens for its group on the machine (`crw-rw---- root kvm`), and the program runs as
// an ordinary user. Docker is given that group by its number. A rootless podman numbers groups
// apart, so there the program keeps the groups of whoever runs the agent.
//
//     program_devices(['/dev/kvm'], {name: 'docker'})                    ['--device', '/dev/kvm', '--group-add', '993']
//     program_devices(['/dev/kvm'], {name: 'podman', rootless: true})    ['--device', '/dev/kvm', '--group-add', 'keep-groups']
function program_devices(devices, engine)
{
    if ((devices === undefined) || (devices === null) || (devices.length === 0)) {
        return [];
    }
    const groups = is_rootless(engine) ? ['keep-groups'] : Array.from(new Set(devices.map(group_of)));
    return devices.flatMap(v => ['--device', v]).concat(groups.flatMap(v => ['--group-add', v]));
}

// Which of them this machine has, and whether a program here could open each: {'/dev/kvm': 'open'},
// or 'closed'; no key for one the machine lacks. Whoever runs the agent tries it, since a program
// runs as them. Under docker its group is enough too, which docker gives a program whoever they are.
program_devices.here = function (engine) {
    const out = {};
    for (const device of DEVICES) {
        const refused = open_refused(device);
        if (NOTHING.includes(refused) === false) {
            out[device] = ((refused === null) || ((is_rootless(engine) === false) && group_opens(device))) ? 'open' : 'closed';
        }
    }
    return out;
};

program_devices.DEVICES = DEVICES;

function is_rootless(engine)
{
    return (engine !== undefined) && (engine !== null) && (engine.rootless === true);
}

function group_of(device)
{
    const stat = fs.statSync(device, {throwIfNoEntry: false});
    if (stat === undefined) {
        throw new Error(`this machine has no ${device}`);
    }
    return String(stat.gid);
}

function group_opens(device)
{
    const stat = fs.statSync(device, {throwIfNoEntry: false});
    return (stat !== undefined) && ((stat.mode & 0o060) === 0o060);
}

// Why this user cannot open it to read and write, as the system names it: 'EACCES'; null once it did
function open_refused(device)
{
    try {
        fs.closeSync(fs.openSync(device, 'r+'));
        return null;
    }
    catch (error) {
        return error.code;
    }
}

module.exports = program_devices;
