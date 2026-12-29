const docker_read = require('./docker_read');

// The folder of another compose project of that name on a machine, '' for none. compose knows a
// project by its name alone, its folder's where its file gives none: up for this one would make the
// other's containers again as its own, and down would end them. A container that is stopped counts:
// it is that project's still.
//
//     folder   the folder this one is in there
async function compose_project_elsewhere(app, remote, project, folder)
{
    const said = await docker_read(app, remote, ['ps', '--all', '--filter', `label=com.docker.compose.project=${project}`, '--format', '{{.Label "com.docker.compose.project.working_dir"}}']);
    return said.split('\n').map(v => v.trim()).find(v => (v !== '') && (v !== folder)) || '';
}

module.exports = compose_project_elsewhere;
