import format_token_section from './format_token_section.js';
import token_level_of from './token_level_of.js';
import token_sections from './token_sections.js';

// The sections a token has rights in, each in a few words with the names it is kept to there:
// "files write", " in ", ~/notes. A token not made yet has null for the apps it makes.
//
//     out    [{value, level, said, more, names}], more the words that lead to the names
function token_sections_said(token)
{
    return token_sections.map(v => Object.assign({value: v.value, level: token_level_of(v, token.rights), said: format_token_section(v, token.rights)}, kept_of(v, token))).filter(v => (v.said !== ''));
}

function kept_of(section, token)
{
    if (section.value === 'files') {
        return {more: (token.folders.length === 0) ? '' : ' in ', names: token.folders};
    }
    if (section.value === 'versions') {
        return {more: (token.services.length === 0) ? ' of every app folder' : ' of ', names: token.services};
    }
    if (['apps', 'app_folders'].includes(section.value) && token.rights.includes(section.value) && token.apps_own) {
        const made = (token.apps === null) ? [] : token.apps;
        const none_said = (token.apps === null) ? '' : ', none yet';
        return {more: `, only the apps it makes${(made.length === 0) ? none_said : ': '}`, names: made};
    }
    return {more: '', names: []};
}

export default token_sections_said;
