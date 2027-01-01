import token_level_of from './token_level_of.js';

// The rights to see a machine, each as what it shows
const SHOWN = {status: 'status', metrics: 'charts', processes: 'processes', ports: 'ports', disks: 'disks', packages: 'packages', containers: 'containers', vulnerabilities: 'CVEs'};

// What whoever holds a token may do in one section (token_sections), for a person who gives it: the words of
// its level, or, for a choice of rights that is no level, those of its own. Names are apart from the words,
// for the page to draw as code (token_words):
//
//     ['Read-write: ', {name: '~/notes'}]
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
        return [`Read-only: ${section.rights.filter(v => token.rights.includes(v)).map(v => SHOWN[v]).join(', ')}`];
    }
    if ((section.value === 'files') && (level.rights.length > 0)) {
        return [`${level.said}: `, ...folders_listed(token)];
    }

    // A fenced terminal sees the folders and the machine's programs, and a box of ai-box the folders alone,
    // with the internet whether the terminal has it or not
    if (value === 'fenced') {
        const network = token.fence_with.includes('internet') ? 'internet, no LAN' : 'no network';
        const boxes = token.fence_with.includes('ai-box') ? ', ai-box with internet' : '';
        return [`${level.said}: `, ...folders_listed(token), `, programs, ${network}${boxes}`];
    }
    return [level.said];
}

// The folders it is kept within, or that it has any where none is typed yet
function folders_listed(token)
{
    return (token.folders.length === 0) ? ['its folders'] : names_listed(token.folders);
}

// The apps: what it may do with them, the ones it made where it is kept to those, and new versions of some
function apps_said(section, token, value)
{
    const out = [(value === null) ? apps_part_said(section, token) : level_said(section, value)].filter(v => (v !== ''));
    const makes = token.rights.includes('apps') || token.rights.includes('app_folders');
    if (makes && token.apps_own && (token.apps !== null)) {
        out.push(...((token.apps.length === 0) ? [' (none yet)'] : [' (', ...names_listed(token.apps), ')']));
    }
    if ((value === null) && token.rights.includes('versions')) {
        out.push((out.length === 0) ? 'Deploy: ' : '; deploy: ', ...((token.services.length === 0) ? ['all app folders'] : names_listed(token.services)));
    }
    return out;
}

// What it may do with the apps where no level says it: with pages and sockets alone, for which nothing runs,
// or with those that run on a machine alone, in a container; '' where all it has is new versions
function apps_part_said(section, token)
{
    const pages = token.rights.includes('apps');
    const programs = token.rights.includes('app_folders');
    if (pages && programs) {
        return token.apps_own ? level_said(section, 'create') : 'Read-write: all pages, sockets, app folders in containers';
    }
    if (pages) {
        return token.apps_own ? 'Read-write: own pages, sockets' : 'Read-write: all pages, sockets';
    }
    if (programs) {
        return token.apps_own ? 'Read-write: own app folders' : 'Read-write: all app folders in containers';
    }
    return token.rights.includes('apps_read') ? level_said(section, 'read') : '';
}

function level_said(section, value)
{
    return section.levels.find(v => (v.value === value)).said;
}

// Names one after another, each apart: notes, board, shop
function names_listed(names)
{
    return names.flatMap((v, i) => (i === 0) ? [{name: v}] : [', ', {name: v}]);
}

export default token_section_said;
