const container_wanted = require('./container_wanted');
const program_mark = require('./program_mark');
const secrets_of_service = require('./secrets_of_service');
const secrets_text = require('../../../helpers/secrets_text');
const text_mark = require('../../../helpers/text_mark');

// What a machine's door has to find there before it wakes a sleeping service by itself, said with the
// service in the door table (doors_table): just what serviceman's own start would leave as it is. Any
// other was changed while it slept, and is serviceman's to start.
//
//     wanted  the container as it is made now, of a docker service and of a program in an image; null
//             where it cannot be made (container_wanted)
//     ready   of a program, what its start puts on the machine first (agent_program_ready): {secrets, cwd,
//             mark}, a mark of its secrets, its folder and the mark of its install line, null for none
function door_wake_terms(app, remote, service)
{
    const out = {};
    if ((service.image !== undefined) && (service.image !== null)) {
        out.wanted = container_wanted.of(app, remote, service);
    }
    if (service.type === 'shell') {
        const secrets = secrets_of_service(app, service);
        const {install} = service.lifecycle;
        out.ready = {
            secrets: (Object.keys(secrets).length === 0) ? null : text_mark(secrets_text(secrets)),
            cwd: service.cwd,
            mark: (install === null) ? null : program_mark(install),
        };
    }
    return out;
}

module.exports = door_wake_terms;
