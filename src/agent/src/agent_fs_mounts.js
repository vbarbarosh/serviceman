const agent_fs_path = require('./agent_fs_path');
const mounts_read = require('./mounts_read');

// What is mounted at a folder or in it, a disk of its own or a folder of another machine: a copy
// of that folder goes into them, and so does its delete.
//
//     {items: [{path, type}]}    type as the machine calls it: ext4, fuse.sshfs, nfs4
async function agent_fs_mounts(params)
{
    const full = agent_fs_path(params.path, params.root);
    const found = mounts_read('/proc/self/mountinfo').filter(v => mounts_read.inside_or_at(v.point, full));
    return {items: found.map(v => ({path: v.point, type: v.type}))};
}

module.exports = agent_fs_mounts;
