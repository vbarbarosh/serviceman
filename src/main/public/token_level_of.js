// The level a token's rights put one section at (token_sections), by its value; null for a choice of its rights
// that is no level, a part of one most often, which has words of its own (token_section_said). A read alone
// beside a right that holds it is that right: files_read with files is write.
function token_level_of(section, token)
{
    const held = section.rights.filter(v => token.rights.includes(v) && (is_under(section, v, token.rights) === false));
    const found = section.levels.find(v => is_level_given(v, held, token));
    return (found === undefined) ? null : found.value;
}

function is_under(section, right, rights)
{
    return (section.under[right] !== undefined) && section.under[right].some(v => rights.includes(v));
}

// New versions kept to some app folders are less than a level gives, which is of every one
function is_level_given(level, held, token)
{
    return (level.rights.length === held.length)
        && level.rights.every(v => held.includes(v))
        && ((level.apps_own === undefined) || (level.apps_own === token.apps_own))
        && ((level.rights.includes('versions') === false) || (token.services.length === 0));
}

token_level_of.is_under = is_under;

export default token_level_of;
