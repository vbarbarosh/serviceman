const agent_ai_box_door_py = require('./agent_ai_box_door_py');
const agent_dir = require('./agent_dir');
const agent_fence_py = require('./agent_fence_py');
const agent_fs_path = require('./agent_fs_path');
const fs = require('fs');
const path = require('path');

const PROGRAMS = {'fence.py': agent_fence_py, 'ai_box_door.py': agent_ai_box_door_py};

// The command line of a fence: the program itself, written into the agent's folder with the one for
// ai-box when what is there is not them, then what it is asked. What the boxes of a token keep,
// their sign-in to Claude first of all, is in a folder there too, named by the token.
//
//     fence = {token, folders, internet, ai_box}   with no token where it is only checked
function agent_fence_argv(fence, ...asked)
{
    for (const [name, text] of Object.entries(PROGRAMS)) {
        const file = path.join(agent_dir(), name);
        if ((fs.existsSync(file) === false) || (fs.readFileSync(file, 'utf8') !== text)) {
            fs.writeFileSync(`${file}.new`, text, {mode: 0o755});
            fs.renameSync(`${file}.new`, file);
        }
    }
    const internet = fence.internet ? ['--internet'] : [];
    const ai_box = fence.ai_box ? ['--ai-box', path.join(agent_dir(), 'ai-box', fence.token || '')] : [];
    return ['python3', '-I', path.join(agent_dir(), 'fence.py')].concat(asked, internet, ai_box, fence.folders.map(v => agent_fs_path(v)));
}

module.exports = agent_fence_argv;
