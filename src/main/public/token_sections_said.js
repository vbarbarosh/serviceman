import token_level_of from './token_level_of.js';
import token_section_brief from './token_section_brief.js';
import token_section_said from './token_section_said.js';
import token_sections from './token_sections.js';

// The sections a token has rights in, as the page says each:
//
//     out    [{value, label, said, brief}], said its sentence, brief a few words for a row in a list, both
//            with their names apart (token_section_said)
function token_sections_said(token)
{
    const held = token_sections.filter(v => (token_level_of(v, token) !== 'none'));
    return held.map(v => ({value: v.value, label: v.label, said: token_section_said(v, token), brief: token_section_brief(v, token)}));
}

export default token_sections_said;
