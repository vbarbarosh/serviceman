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
    return `${cwd} on ${remote} has a compose.override.yaml of its own: serviceman writes a picked database into one of that name and does not write over yours. Move what it holds into compose.yaml, then pick again.`;
}

module.exports = docker_folder_override_refusal;
