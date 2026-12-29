const agent_box_argv = require('./agent_box_argv');
const agent_box_stream = require('./agent_box_stream');

// A folder a container writes, or a docker volume, whole, as one tar written on the way out: every
// file with its owner by number, its mode, its links and its second names, read as root in a box
// (agent_box_argv). What stands still while it is read is what a move wants: a file that changes
// meanwhile ends the tar with an error, where agent_tar_get takes a live log as it was.
//
//     target = {source}, a path from / or the name of a docker volume
function agent_box_tar_get(options, target)
{
    return agent_box_stream(options, {source: String(target.source), write: false, argv: ['tar', '-C', agent_box_argv.INSIDE, '-cf', '-', '.']});
}

module.exports = agent_box_tar_get;
