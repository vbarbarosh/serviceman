import token_level_of from './token_level_of.js';

// One section of a token's rights in a few words, for its row in the list of tokens, names apart as in
// token_section_said: "files write in ~/notes", "apps create: notes, board"; for a choice of rights that is no
// level, what it is of: "machines: status, metrics", "apps: deploy to notes"
function token_section_brief(section, token)
{
    const level = token_level_of(section, token);
    const name = section.label.toLowerCase();
    if (section.value === 'apps') {
        return apps_brief(token, level);
    }
    if (level === null) {
        return [`${name}: ${section.rights.filter(v => token.rights.includes(v)).join(', ')}`];
    }
    if ((section.value === 'files') && (token.folders.length > 0)) {
        return [`${name} ${level} in `, ...names_joined(token.folders)];
    }
    if (level === 'fenced') {
        const more = ['internet', 'ai-box'].filter(v => token.fence_with.includes(v));
        return [`${name} sandboxed in `, ...((token.folders.length === 0) ? ['its folders'] : names_joined(token.folders)), ...((more.length === 0) ? [] : [`, ${more.join(', ')}`])];
    }
    return [`${name} ${level}`];
}

function apps_brief(token, level)
{
    const out = [(level === null) ? apps_part_brief(token) : `apps ${level}`];
    const makes = token.rights.includes('apps') || token.rights.includes('app_folders');
    if (makes && token.apps_own && (token.apps !== null)) {
        out.push(...((token.apps.length === 0) ? [' (none yet)'] : [': ', ...names_joined(token.apps)]));
    }
    if ((level === null) && token.rights.includes('versions')) {
        out.push((out[0] === 'apps') ? ': deploy to ' : ', deploy to ', ...((token.services.length === 0) ? ['all app folders'] : names_joined(token.services)));
    }
    return out;
}

function apps_part_brief(token)
{
    const pages = token.rights.includes('apps');
    const programs = token.rights.includes('app_folders');
    if (pages && programs) {
        return token.apps_own ? 'apps create' : 'apps: pages, sockets, app folders in containers';
    }
    if (pages) {
        return token.apps_own ? 'apps: own pages, sockets' : 'apps: pages, sockets';
    }
    if (programs) {
        return token.apps_own ? 'apps: own app folders' : 'apps: app folders in containers';
    }
    return token.rights.includes('apps_read') ? 'apps read' : 'apps';
}

function names_joined(names)
{
    return names.flatMap((v, i) => (i === 0) ? [{name: v}] : [', ', {name: v}]);
}

export default token_section_brief;
