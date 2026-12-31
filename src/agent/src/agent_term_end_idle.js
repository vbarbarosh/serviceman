const agent_term_end = require('./agent_term_end');
const agent_term_own = require('./agent_term_own');
const agent_term_read = require('./agent_term_read');
const agent_term_running = require('./agent_term_running');
const term_name_valid = require('../../helpers/term_name_valid');

// Ends the terminal `name` as agent_term_end does, unless something runs in it beside its shell,
// which would end too: then the terminal is left as it is, and what runs is named:
//
//     {ended: false, running: ['node count.js']}
async function agent_term_end_idle(params)
{
    const found = term_name_valid(params.name) ? agent_term_read(params.name) : null;
    if (found !== null) {
        agent_term_own(found, params.fence);
    }
    const running = (found === null) ? [] : agent_term_running(params.name);
    if (running.length > 0) {
        return {ended: false, running};
    }
    return await agent_term_end(params);
}

module.exports = agent_term_end_idle;
