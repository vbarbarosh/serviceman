const agent_fs_path = require('./agent_fs_path');
const fs = require('fs');

// The folders of an exact copy given the modes they had where they came from, once all in them is
// written: a private folder, 0700, is private here too. In the order given, the deepest first, since
// one that shuts its folder would shut those under it. Only a folder itself, never what a link
// under its name leads to.
//
//     params = {dirs: [{path, mode}], root}
async function agent_dir_modes(params)
{
    for (const item of (Array.isArray(params.dirs) ? params.dirs : [])) {
        const full = agent_fs_path(item.path, params.root, {itself: true});
        const handle = await fs.promises.open(full, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
        try {
            await handle.chmod(item.mode & 0o7777);
        }
        finally {
            await handle.close();
        }
    }
    return {};
}

module.exports = agent_dir_modes;
