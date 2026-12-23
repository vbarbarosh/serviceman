import door_of from './door_of.js';
import door_routes_said from './door_routes_said.js';

// How a name at a machine's door stands, from what serviceman knows: set aside, answered by no
// service, its machine away, no door asked for there or one its web server cannot reach, its
// table not sent, or answering.
//
//     rule      {service, off}, service '*' for the app whose address a name is
//     remote    the machine, as the status has it
//     names     the names of the services there are
//
//     {tone, text, hint}   tone a state pill's: run, idle, bad or busy
function door_rule_state(rule, remote, names)
{
    if (rule.off) {
        return {tone: 'idle', text: 'set aside', hint: 'Not answered for now: Answer again takes it back'};
    }
    if ((rule.service !== '*') && (names.includes(rule.service) === false)) {
        return {tone: 'bad', text: 'no such service', hint: `No service is named ${rule.service}`};
    }
    if (remote.phase !== 'online') {
        return {tone: 'bad', text: 'machine offline', hint: 'Its door goes on with the table it holds; serviceman cannot tell how it answers'};
    }
    const door = door_of(remote);
    if (door === null) {
        return {tone: 'busy', text: 'no door yet', hint: 'Its agent has no door: How doors work, on Doors, says how to ask for one'};
    }
    if (door.mode === '0600') {
        return {tone: 'busy', text: 'door not open', hint: 'Its door is for the agent\'s own user alone (0600), so its web server cannot reach it: How doors work, on Doors, says how to open it'};
    }
    const routes = door_routes_said(remote);
    if (routes.tone === 'bad') {
        return {tone: 'bad', text: 'its table not sent', hint: routes.hint};
    }
    return {tone: 'run', text: 'answers', hint: routes.text};
}

export default door_rule_state;
