import door_of from './door_of.js';
import door_routes_said from './door_routes_said.js';

// How a name at a machine's door stands, from what serviceman knows: set aside, answered by no
// service, its machine away, no door asked for there or one its web server cannot reach, its
// table not sent, or active.
//
//     rule      {service, off}, service '*' for the app whose address a name is
//     remote    the machine, as the status has it
//     names     the names of the services there are
//
//     {tone, text, hint}   tone a state pill's: run, idle, bad or busy
function door_rule_state(rule, remote, names)
{
    if (rule.off) {
        return {tone: 'idle', text: 'disabled', hint: ''};
    }
    if ((rule.service !== '*') && (names.includes(rule.service) === false)) {
        return {tone: 'bad', text: 'service not found', hint: `No service ${rule.service}`};
    }
    if (remote.phase !== 'online') {
        return {tone: 'bad', text: 'machine offline', hint: 'Keeps the last routes'};
    }
    const door = door_of(remote);
    if (door === null) {
        return {tone: 'busy', text: 'not set up', hint: 'No socket, see Docs'};
    }
    if (door.mode === '0600') {
        return {tone: 'busy', text: 'no access', hint: 'Socket mode 0600, set 0660'};
    }
    const routes = door_routes_said(remote);
    if (routes.tone === 'bad') {
        return {tone: 'bad', text: 'update failed', hint: routes.hint};
    }
    return {tone: 'run', text: 'active', hint: `Routing: ${routes.text}`};
}

export default door_rule_state;
