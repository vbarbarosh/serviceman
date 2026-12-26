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
    const kept = model.volumes.map(v => v.target).filter(v => v !== '').join(', ');
    const lines = [];
    if (model.type === 'docker') {
        if (kept === '') {
            lines.push('nothing kept: its files go with its container', 'it is made again when what it runs or keeps changes');
        }
        else {
            lines.push(`keeps ${kept}`);
        }
        return {folder: null, lines, warn: ''};
    }

    const own = (model.cwd === '') && (model.install !== '');
    const folder = folder_of(model, home, own ? made : '');
    const app_folder = (model.command === 'bin/run') && model.cwd.startsWith('/');
    const inside = (model.image !== '');
    lines.push(app_folder ? `keeps ${model.cwd}/data/ through a new version` : `its files stay in ${folder.path}${folder.words}`);
    const says = inside ? [] : ['It runs on the machine itself, and a restart takes nothing away.'];

    // An update line works in the folder as it is (program_install_here)
    if (own && (model.update === '')) {
        lines.push('emptied when it installs itself again');
        says.push('That folder is emptied when it installs itself again.');
    }
    if (app_folder) {
        says.push('A new version takes the place of everything there but data/.');
    }
    folder.says = says.join(' ');

    if (inside === false) {
        return {folder, lines, warn: (kept === '') ? '' : `${kept} is not kept: kept paths work only in an image`};
    }
    if (kept !== '') {
        lines.push(`keeps ${kept}`);
    }
    if (app_folder === false) {
        lines.push('all else it writes goes with its container');
    }
    return {folder, lines, warn: ''};
}

// Where a program runs, as its agent finds it (agent_program_start): the folder it names, the one
// serviceman made for its install line, or the one of all that name none
function folder_of(model, home, made)
{
    if (model.cwd.startsWith('/')) {
        return {path: model.cwd, words: ''};
    }
    if (made === null) {
        return {path: '', words: 'a folder serviceman makes for it'};
    }
    const name = (model.cwd === '') ? made : model.cwd;
    const tail = (name === '') ? '' : `/${name}`;
    return (home === null) ? {path: `services${tail}`, words: ', in its agent\'s folder'} : {path: `${home}${tail}`, words: ''};
}

export default service_keeps_said;
