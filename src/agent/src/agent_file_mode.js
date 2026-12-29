const fs = require('fs');

// A file of an exact copy has the mode it had where it came from: read, write and run, for its
// owner, its group and the others. Never the bits that run it as another user (setuid, setgid): an
// agent that is root here would give a file of the other machine root's rights on this one.
function agent_file_mode(file, mode)
{
    if (Number.isInteger(mode) === false) {
        throw new Error('an exact copy says the mode of each file, and this one has none');
    }
    fs.chmodSync(file, mode & 0o777);
}

module.exports = agent_file_mode;
