import token_sections from './token_sections.js';

// The rights with one section put at another of its levels (token_sections), by its value, the other sections'
// as they were. They come in the order the sections give them, and a right no section names is kept, last.
function token_section_set(rights, section, value)
{
    const level = section.levels.find(v => (v.value === value));
    if (level === undefined) {
        throw new Error(`${section.label} cannot be set to ${value}`);
    }
    const kept = rights.filter(v => (section.rights.includes(v) === false)).concat(level.rights);
    const named = token_sections.flatMap(v => v.rights);
    return named.filter(v => kept.includes(v)).concat(kept.filter(v => (named.includes(v) === false)));
}

export default token_section_set;
