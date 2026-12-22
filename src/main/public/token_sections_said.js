import format_token_section from './format_token_section.js';
import token_level_of from './token_level_of.js';
import token_sections from './token_sections.js';

// The sections a token has rights in, each in a few words: [{value, level, said}]
function token_sections_said(token)
{
    return token_sections.map(v => ({value: v.value, level: token_level_of(v, token.rights), said: format_token_section(v, token.rights)})).filter(v => (v.said !== ''));
}

export default token_sections_said;
