// A command longer than this is cut in its row, its first letters telling it: the form has the
// whole of it
const COMMAND_MAX = 110;

// How a program is started again when it stops, by its policy
const RESTART_WORDS = {
    on_failure: ' · started again when it crashes',
    always: ' · started again whenever it stops',
    never: ' · stays stopped when it stops',
};

// One row of a service's page as the pieces of a sentence: what somebody wrote in its config in
// code, the words around it muted.
//
//     id       the row: 'runs', 'where', 'keep' or 'policy'; any other has no sentence of its own
//     model    the service, as its form has it (service_form)
//     more     {given, keeps, here, folders}: the policy where the service says nothing; where
//              its files are (service_keeps_said); the machine serviceman itself is on, '' for
//              unknown; how many folders it is given among its variables
//     ->       [{text: 'bin/run', code: true}, {text: ' on the machine itself', muted: true}],
//              {text, href} for an address to open, or null
function service_row_said(id, model, more)
{
    if (id === 'runs') {
        return runs_said(model, more.here);
    }
    if (id === 'where') {
        return where_said(model);
    }
    if (id === 'keep') {
        return keep_said(model, more.keeps, more.folders);
    }
    return (id === 'policy') ? policy_said(model, more.given) : null;
}

function runs_said(model, here)
{
    if (model.type === 'external') {
        return (model.socket === '') ? [muted('already answers at '), code(model.upstream)] : [muted('already runs, and listens on '), code(model.socket)];
    }
    if (model.type === 'files') {
        if (model.folder !== '') {
            return [muted('the files in '), code(model.folder)];
        }
        const from = (model.github === '') ? [] : [muted(', from '), {text: model.github.replace('https://', ''), href: model.github}];
        return [{text: 'its own files'}, muted(`, kept by serviceman${(here === '') ? '' : ` on ${here}`}`), ...from];
    }
    if (model.type === 'docker') {
        const what = model.compose ? [code('docker compose up -d'), muted(' in '), code(model.cwd)] : [muted('the docker image '), code(model.image)];
        const network = (model.network === '') ? [] : [muted(', in the network '), code(model.network)];
        return [...what, ...port_said(model.port), ...network];
    }

    const command = (model.command || model.argv).replace(/\s*\\?\n\s*/g, ' ');
    const first = (command.length > COMMAND_MAX) ? `${command.slice(0, COMMAND_MAX - 1)}…` : command;
    const where = (model.image === '') ? [muted(' on the machine itself')] : [muted(' in a docker container of '), code(model.image)];
    const given = (model.image === '') ? [] : model.devices.flatMap(v => [muted(', given '), code(v)]);
    return [code(first), ...where, ...given, ...port_said(model.port)];
}

// Its machine while no name says it: what already answers somewhere has none, and a tag is every
// machine carrying it, until a start picks one
function where_said(model)
{
    if (model.type === 'external') {
        return [muted('reached from the one serviceman runs on')];
    }
    const names = model.places.map(v => v.text).filter(v => v !== '');
    const said = names.flatMap((v, i) => [muted((i === 0) ? 'any with the tag ' : ', then '), code(v)]);
    return (said.length === 0) ? null : said;
}

function port_said(port)
{
    return (port === '') ? [] : [muted(', on port '), code(port)];
}

// Where its files are and what of them stays: a program's folder, and the paths a container keeps,
// those of the folders it is given among them (folder_env_inside)
function keep_said(model, keeps, folders)
{
    const given = Array.from({length: (model.image === '') ? 0 : folders}, (_, i) => `/data/files${(i === 0) ? '' : `-${i + 1}`}`);
    const paths = model.volumes.map(v => v.target).filter(v => v !== '').concat(given);
    const kept = paths.flatMap((v, i) => (i === 0) ? [code(v)] : [muted(', '), code(v)]);
    if (keeps.folder === null) {
        return (paths.length === 0) ? [{text: 'nothing'}, muted(': what it writes goes when its container is made again')] : [...kept, muted(' · all else goes when its container is made again')];
    }

    const out = (keeps.folder.path === '') ? [] : [code(keeps.folder.path)];
    if (keeps.folder.words !== '') {
        out.push(muted(keeps.folder.words));
    }
    if ((model.command === 'bin/run') && model.cwd.startsWith('/')) {
        out.push(muted(' · data/ stays through a new version'));
    }
    else if ((model.cwd === '') && (model.install !== '') && (model.update === '')) {
        out.push(muted(' · emptied when it installs itself again'));
    }
    if ((paths.length > 0) && (model.image !== '')) {
        out.push(muted(' · keeps '), ...kept);
    }
    return out;
}

function policy_said(model, given)
{
    const out = [];
    if ((model.start === 'always') || ((model.type === 'shell') && (model.port === ''))) {
        out.push({text: 'with serviceman'}, muted(', and runs all the time'));
    }
    else {
        const idle = (model.stop_after_idle === '') ? given.stop_after_idle : model.stop_after_idle;
        out.push({text: 'at the first request'}, muted(model.never_stop ? ' · never sleeps' : ` · sleeps after ${idle} without one`));
    }
    out.push(muted(RESTART_WORDS[model.restart] || ''));
    if (model.never_request_timeout) {
        out.push(muted(' · a request waits for as long as it takes'));
    }
    else if (model.request_timeout !== '') {
        out.push(muted(` · a request waits ${model.request_timeout}`));
    }
    return out;
}

function code(text)
{
    return {text, code: true};
}

function muted(text)
{
    return {text, muted: true};
}

export default service_row_said;
