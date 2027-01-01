const docker_folder_marks = require('./docker_folder_marks');

// Why a docker folder cannot be given a database as its compose.override.yaml stands, or null:
// serviceman writes its own file of that name at every start, and one that is the person's own,
// its first line not serviceman's, is never written over
//
//     text    the folder's compose.override.yaml, null when there is none
//     cwd     the folder
//     remote  the name of its machine
function docker_folder_override_refusal(text, cwd, remote)
{
    if ((text === null) || (text.split('\n')[0].trimEnd() === docker_folder_marks.override)) {
        return null;
    }
    return `compose.override.yaml already exists in ${cwd} on ${remote}: merge it into compose.yaml`;
}

module.exports = docker_folder_override_refusal;
