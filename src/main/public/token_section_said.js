import token_level_of from './token_level_of.js';

// The rights to see a machine, each as what it shows
const SHOWN = {status: 'status', metrics: 'charts', processes: 'processes', ports: 'ports', disks: 'disks', packages: 'packages', containers: 'containers', vulnerabilities: 'security holes'};

// Words in a sentence: "status, charts and processes"
const WORDS = new Intl.ListFormat('en-GB', {type: 'conjunction'});

// What whoever holds a token may do in one section (token_sections), said to a person who gives it: the
// sentence of its level, or, for a choice of rights that is no level, one of its own. Names are apart from the
// words, for the page to draw as code (token_words):
//
//     ['It reads and changes files in ', {name: '~/notes'}, '.']
//
//     token    as GET /api/v1/tokens gives it; its apps null for one not made yet
function token_section_said(section, token)
{
    const value = token_level_of(section, token);
    const level = section.levels.find(v => (v.value === value));
    if (section.value === 'apps') {
        return apps_said(section, token, value);
    }
    if (level === undefined) {
        return [`It sees only their ${WORDS.format(section.rights.filter(v => token.rights.includes(v)).map(v => SHOWN[v]))}.`];
    }
    if ((section.value === 'files') && (level.rights.length > 0)) {
        return [`${level.said} `, ...((token.folders.length === 0) ? ['the folders you name'] : names_listed(token.folders)), '.'];
    }
    if (value === 'fenced') {
        const end = token.fence_with.includes('internet') ? ', nothing else.' : ', nothing else, and has no network.';
        const boxes = token.fence_with.includes('ai-box') ? ' ai-box opens boxes from there on those folders alone, with the internet.' : '';
        return [`${level.said} `, ...fence_listed(token), `${end}${boxes}`];
    }
    return [level.said];
}

// What a fenced terminal sees: the folders, and what is there with them
function fence_listed(token)
{
    const more = ["the machine's programs"].concat(token.fence_with.includes('internet') ? ['the internet'] : []);
    const all = (token.folders.length === 0) ? ['the folders you name'].concat(more) : token.folders.concat(more);
    return WORDS.formatToParts(all).map(v => token.folders.includes(v.value) ? {name: v.value} : v.value);
}

// The apps: what it may do with them, the ones it made where it is kept to those, and new versions of some
function apps_said(section, token, value)
{
    const out = [(value === null) ? apps_part_said(section, token) : level_said(section, value)].filter(v => (v !== ''));
    const makes = token.rights.includes('apps') || token.rights.includes('app_folders');
    if (makes && token.apps_own && (token.apps !== null)) {
        out.push(...((token.apps.length === 0) ? [' It has made none yet.'] : [' It has made ', ...names_listed(token.apps), '.']));
    }
    if ((value === null) && token.rights.includes('versions')) {
        out.push((out.length === 0) ? 'New versions of ' : ' New versions of ', ...((token.services.length === 0) ? ['every app that runs on a machine'] : names_listed(token.services)), '.');
    }
    return out;
}

// What it may do with the apps where no level says it: with pages alone, which serviceman serves and nothing
// runs for, or with those that run on a machine alone; '' where all it has is new versions
function apps_part_said(section, token)
{
    const pages = token.rights.includes('apps');
    const programs = token.rights.includes('app_folders');
    if (pages && programs) {
        return token.apps_own ? level_said(section, 'create') : 'It puts apps up, and updates and removes any, yours too, but those that run outside a container.';
    }
    if (pages) {
        return token.apps_own ? 'It puts up its own pages and updates them. It runs nothing on a machine.' : 'It puts up pages and updates any of them, yours too. It runs nothing on a machine.';
    }
    if (programs) {
        return token.apps_own ? 'It puts up its own apps on a machine, updates and removes them. Yours it cannot touch.' : 'It puts up apps on a machine, and updates and removes any that run in a container there, yours too.';
    }
    return token.rights.includes('apps_read') ? level_said(section, 'read') : '';
}

function level_said(section, value)
{
    return section.levels.find(v => (v.value === value)).said;
}

// Names in a sentence, each apart: notes, board and shop
function names_listed(names)
{
    return WORDS.formatToParts(names).map(v => (v.type === 'element') ? {name: v.value} : v.value);
}

export default token_section_said;
