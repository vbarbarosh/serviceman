const agent_dir = require('./agent_dir');
const agent_services_dir = require('./agent_services_dir');
const fs = require('fs');
const path = require('path');
const program_install_here = require('../../helpers/program_install_here');
const text_mark = require('../../helpers/text_mark');

// Whether serviceman's own start of a program would find nothing to bring here first: its secrets on this
// machine are the ones it has now (agent_secrets_put), and its folder is as its install line leaves it
// (agent_program_install). A door wakes one only then: what changed while it slept is serviceman's to bring.
//
//     where  the program in the door table (doors_table), its `ready` {secrets, cwd, mark}: the mark of its
//            secrets, null for none; its folder, and the mark of its install line, null for one with none.
//            A serviceman from before says none of it, and the program is woken as it is
function agent_program_ready(where)
{
    if (where.ready === undefined) {
        return true;
    }
    if (secrets_mark(where.service) !== where.ready.secrets) {
        return false;
    }
    return (where.ready.mark === null) || (program_install_here.mark_read(path.resolve(agent_services_dir(), where.ready.cwd)) === where.ready.mark);
}

function secrets_mark(service)
{
    try {
        return text_mark(fs.readFileSync(path.join(agent_dir(), 'secrets', `${service}.tsv`), 'utf8'));
    }
    catch {
        return null;
    }
}

module.exports = agent_program_ready;
