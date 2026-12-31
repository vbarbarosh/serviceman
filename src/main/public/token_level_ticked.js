import token_level_of from './token_level_of.js';

// The level one section of a token is at (token_sections) as its page has it ticked, by its value; null for a
// choice of rights that is no level, new versions of no app folder among them, which is what they are until
// one is ticked
//
//     fields    {rights_chosen, services_every, services_chosen, apps_own}, as token_form has them
function token_level_ticked(section, fields)
{
    const {rights_chosen: rights, services_every, services_chosen, apps_own} = fields;
    if ((section.value === 'apps') && rights.includes('versions') && (services_every === false) && (services_chosen.length === 0)) {
        return null;
    }
    return token_level_of(section, {rights, services: services_every ? [] : services_chosen, apps_own});
}

export default token_level_ticked;
