// The lines serviceman marks what it writes in a docker service kept as a folder with, for the
// databases picked on its page (docker_folder_databases_put). In `env`, its block runs from
// env_begin to env_end, and every line outside it is the person's. A compose.override.yaml is
// serviceman's when its first line is `override`; one without it is the person's own, never
// written over and never removed. Both are found by these words in the folders written before,
// so they still name the Data tab the databases were picked in then.
const docker_folder_marks = {
    env_begin: '# serviceman: the databases picked in its Data tab, written at every start',
    env_end: '# serviceman: end',
    override: '# Written by serviceman at every start, for the databases picked in its Data tab',
};

module.exports = docker_folder_marks;
