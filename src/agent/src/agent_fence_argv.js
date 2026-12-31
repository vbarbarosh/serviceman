const agent_dir = require('./agent_dir');
const agent_fence_py = require('./agent_fence_py');
const agent_fs_path = require('./agent_fs_path');
const fs = require('fs');
const path = require('path');

// The command line of a fence: the program itself, written into the agent's folder when what is
// there is not it, then what it is asked.
//
//     fence = {token, folders, internet}
function agent_fence_argv(fence, ...asked)
{
    const file = path.join(agent_dir(), 'fence.py');
    if ((fs.existsSync(file) === false) || (fs.readFileSync(file, 'utf8') !== agent_fence_py)) {
        fs.writeFileSync(`${file}.new`, agent_fence_py);
        fs.renameSync(`${file}.new`, file);
    }
    return ['python3', '-I', file].concat(asked, fence.internet ? ['--internet'] : [], fence.folders.map(v => agent_fs_path(v)));
}

module.exports = agent_fence_argv;
