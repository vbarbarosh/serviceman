const agent_fs_path = require('./agent_fs_path');
const fs = require('fs');
const path = require('path');

// The room left on the disk a folder is on, or will be on once made: free bytes, and free
// inodes, null on a filesystem that counts none (btrfs says 0 of 0). With params.dev, dev as well: the
// same for every folder of that filesystem
async function agent_fs_room(params)
{
    let at = agent_fs_path(params.path, params.root);
    while ((fs.existsSync(at) === false) && (at !== path.dirname(at))) {
        at = path.dirname(at);
    }
    const stat = fs.statfsSync(at);
    return Object.assign({bytes_free: stat.bavail*stat.bsize, inodes_free: (stat.files === 0) ? null : stat.ffree}, (params.dev === true) ? {dev: fs.statSync(at).dev} : {});
}

module.exports = agent_fs_room;
