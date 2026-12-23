// Why a name cannot be written at a machine's door: a rule there has it already, and a door
// answers a name with one service; '' when it can.
//
//     remotes    every machine, each with the rules of its door (inbound)
//     machine    whose door
//     host       the name, lowercase
function door_name_taken(remotes, machine, host)
{
    const found = remotes.find(v => v.name === machine);
    const rule = ((found === undefined) || (found.inbound === undefined) || (found.inbound === null)) ? undefined : found.inbound[host];
    if (rule === undefined) {
        return '';
    }
    const service = (typeof rule === 'string') ? rule : rule.service;
    return `The door of ${machine} has it already, answered by ${(service === '*') ? 'the app whose address it is' : service}`;
}

export default door_name_taken;
