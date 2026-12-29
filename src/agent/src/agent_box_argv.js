const fs = require('fs');

// The machine's own folders of programs, seen in the box read only: its tar, du and rm are the
// programs there, with all they are linked with
const HOST_DIRS = ['/bin', '/lib', '/lib32', '/lib64', '/libx32', '/sbin', '/usr'];

// The line that runs a box: one command of this machine's own (tar, du, rm) as root, over one
// folder or one docker volume, seen there as /moved, and nothing else of the machine. docker runs
// it, in a container of an empty image (agent_box_image), so a machine whose user may run docker
// needs no sudo and downloads nothing. What a container wrote belongs to whatever user its image
// runs as: the agent's own user may not read it, cannot give a copy its owner, and cannot delete it.
//
//     docker run --rm --interactive --name serviceman-box-3f9c… --network none … \
//         --mount type=volume,source=notes_db,target=/moved,readonly serviceman-box tar -C /moved -cf - .
//
// --mount and not --volume: a folder that is not there is refused, where --volume makes it, as root.
// A tar's bytes are no log: with docker's own log driver each would be kept on this disk once more.
//
//     box.name     the container's name, for docker rm to end it
//     box.source   a path from /, or the name of a docker volume; null for no folder at all
//     box.write    whether the command may change what is there
//     box.argv     the command
function agent_box_argv(options, box)
{
    const mounts = HOST_DIRS.filter(v => fs.existsSync(v)).map(v => mount_text('bind', v, v, true));
    if (box.source !== null) {
        mounts.push(mount_text(box.source.startsWith('/') ? 'bind' : 'volume', box.source, agent_box_argv.INSIDE, box.write !== true));
    }
    const line = [options.docker, 'run', '--rm', '--interactive', '--name', box.name, '--network', 'none', '--log-driver', 'none', '--pull', 'never', '--security-opt', 'label=disable', '--user', '0:0', '--env', 'PATH=/usr/sbin:/usr/bin:/sbin:/bin'];
    return line.concat(mounts.flatMap(v => ['--mount', v]), [agent_box_argv.IMAGE], box.argv);
}

agent_box_argv.IMAGE = 'serviceman-box';
agent_box_argv.INSIDE = '/moved';

// docker reads a mount as a line of CSV: a path with a comma in it goes in quotes
function mount_text(type, source, target, readonly)
{
    const from = `source=${source}`;
    const field = /[",]/.test(from) ? `"${from.replace(/"/g, '""')}"` : from;
    return `type=${type},${field},target=${target}${readonly ? ',readonly' : ''}`;
}

module.exports = agent_box_argv;
