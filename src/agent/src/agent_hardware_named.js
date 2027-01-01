const agent_hardware_read = require('./agent_hardware_read');

// What a maker leaves in the BIOS of a board or a memory module where a name was to be
const PLACEHOLDERS = ['to be filled by o.e.m.', 'default string', 'system product name', 'system manufacturer', 'system version', 'not specified', 'not applicable', 'not available', 'none', 'n/a', '[n/a]', 'unknown', 'undefined', 'other', 'o.e.m.', 'oem', 'no dimm', 'empty'];
const RE_ZEROS = /^[0. x-]+$/i;

// A name as a maker gave it, null for a placeholder
function agent_hardware_named(text)
{
    const said = agent_hardware_read.clean(text);
    return ((said === null) || RE_ZEROS.test(said) || PLACEHOLDERS.includes(said.toLowerCase())) ? null : said;
}

module.exports = agent_hardware_named;
