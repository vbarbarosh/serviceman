// What a service keeps, and where: {folder, lines, warn} for its card Storage and secrets.
// folder is the one a program's files are in, {path, words, says}, null for an image; lines, the
// card closed; warn, what of it is not so, '' for nothing.
//
// A restart takes nothing away: a program writes into a folder of its machine, and the container
// of an image is started again as it was. What is written into a container goes when it is made
// again, all but the paths it names, which are folders of the machine too (program_docker_argv).
//
//     model  the service, as the form has it
//     home   where the agent of its machine keeps what it installs, null while it is not known
//     made   the folder serviceman made for its install line, null while there is none
function service_keeps_said(model, home, made)
{
    const kept = model.volumes.map(v => v.target).filter(v => v !== '');
    const lines = [];
    if (model.type === 'docker') {
        if (kept.length === 0) {
            lines.push('no volumes', 'files are lost when the container is recreated');
        }
        else {
            lines.push(...kept.map(v => `volume ${v}`));
        }
        return {folder: null, lines, warn: ''};
    }

    const own = (model.cwd === '') && (model.install !== '');
    const folder = folder_of(model, home, own ? made : '');
    const app_folder = (model.command === 'bin/run') && model.cwd.startsWith('/');
    const inside = (model.image !== '');
    lines.push(app_folder ? `${model.cwd}/data/ kept on update` : `files in ${folder.path}${folder.words}`);

    // An update line works in the folder as it is (program_install_here)
    if (own && (model.update === '')) {
        lines.push('emptied on reinstall');
        folder.says = 'Emptied on reinstall';
    }
    if (app_folder) {
        folder.says = 'An update replaces everything except data/';
    }

    if (inside === false) {
        return {folder, lines, warn: (kept.length === 0) ? '' : 'Volumes need an image'};
    }
    lines.push(...kept.map(v => `volume ${v}`));
    if (app_folder === false) {
        lines.push('other files are lost when the container is recreated');
    }
    return {folder, lines, warn: ''};
}

// Where a program runs, as its agent finds it (agent_program_start): the folder it names, the one
// serviceman made for its install line, or the one of all that name none
function folder_of(model, home, made)
{
    if (model.cwd.startsWith('/')) {
        return {path: model.cwd, words: '', says: ''};
    }
    if (made === null) {
        return {path: '', words: 'new folder', says: ''};
    }
    const name = (model.cwd === '') ? made : model.cwd;
    const tail = (name === '') ? '' : `/${name}`;
    return {path: `${(home === null) ? 'services' : home}${tail}`, words: '', says: ''};
}

export default service_keeps_said;
