import APP_SETUP_LINE from './app_setup_line.js';

// Heights in rows of a field: a card's head and the gap under it, and a line of a long command
const CARD_ROWS = 2;
const LINE_ROWS = .5;

// Where each card of a service's Settings stands: what runs, and when, on the left, its variables on
// the right, every other that holds something on the side that is shorter by then; one that holds
// nothing yet goes under both, among the ones of one line. It is asked once as Settings opens, so
// that no card moves while something is typed.
//
//     model      the service, as the form has it (form_from_service)
//     lines      how many lines its command is written in
//     picked     how many variables are filled from its Data tab
//     beside     the cards the page puts among them: 'doors', 'github', 'script'
//
//     [{key: 'left', cards: ['runs', 'policy']}, {key: 'right', cards: ['env', 'address', 'name']},
//      {key: 'rest', cards: ['keep', 'ports']}]
function service_cards_laid(model, {lines, picked, beside})
{
    const is_driven = ['docker', 'shell'].includes(model.type);
    const in_compose = (model.type === 'docker') && model.compose;
    const has_env = is_driven && (in_compose === false);
    const left = ['runs'].concat(is_driven ? ['policy'] : []);
    const right = has_env ? ['env'] : [];
    const rest = [];
    const others = ['address', 'name']
        .concat(((model.type === 'docker') && has_env) ? ['scale'] : [])
        .concat(has_env ? ['keep'] : [])
        .concat((model.type === 'shell') ? ['ports'] : [])
        .concat(beside);

    // How high the cards of a side stand, in rows
    function height_of(ids) {
        let out = 0;
        for (const id of ids) {
            out += CARD_ROWS + rows_of(id, model, {lines, picked});
        }
        return out;
    }

    for (const id of others) {
        if (rows_of(id, model, {lines, picked}) === 0) {
            rest.push(id);
            continue;
        }
        ((height_of(left) < height_of(right)) ? left : right).push(id);
    }
    return [{key: 'left', cards: left}, {key: 'right', cards: right}, {key: 'rest', cards: rest}];
}

// How many rows of fields a card opens with. The addresses its machines answer at are a table as wide
// as the page, and the line for a script has one line: they stand under both sides whatever they hold
function rows_of(id, model, {lines, picked})
{
    if (id === 'runs') {
        const set = ['network', 'user', 'install', 'update', 'stop', 'uninstall'].filter(v => (model[v] !== '') && (model[v] !== APP_SETUP_LINE));
        const own = {docker: 3, shell: 5, external: 2, files: 1}[model.type];
        return own + set.length + Math.max(0, lines - 1)*LINE_ROWS;
    }
    return {
        policy: 3,
        env: model.env.length + model.env_kept.length + picked,
        address: model.hosts.length + 1,
        name: 2,
        scale: ((Number(model.max) > 1) || (model.concurrency !== '')) ? 2 : 0,
        keep: model.volumes.length + model.secrets.length,
        ports: (model.brought.targets.length + model.brought.kept.length === 0) ? 0 : model.brought.targets.length + model.brought.kept.length + 1,
        github: (model.github === '') ? 0 : 3,
        doors: 0,
        script: 0,
    }[id];
}

export default service_cards_laid;
