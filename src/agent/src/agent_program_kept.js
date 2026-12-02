const agent_programs_dir = require('./agent_programs_dir');
const fs = require('fs');
const path = require('path');

// The start this agent kept of a program (agent_program_start), {name, slot, cwd, argv, env,
// spec}, or null when it kept none: never started here, or started by a serviceman that sent no
// spec. It outlives the program, so that its door can start it again (agent_service_target).
function agent_program_kept(name, slot)
{
    try {
        const kept = JSON.parse(fs.readFileSync(agent_program_kept.file(name, slot), 'utf8'));
        return ((kept === null) || (typeof kept !== 'object') || (Array.isArray(kept.argv) === false) || (typeof kept.spec !== 'string')) ? null : kept;
    }
    catch {
        return null;
    }
}

// Beside the note of the running program, `<name>.<slot>.json`, under a name agent_programs_adopt
// does not read as one
agent_program_kept.file = function (name, slot) {
    return path.join(agent_programs_dir(), `${name}.${slot}.start`);
};

module.exports = agent_program_kept;
