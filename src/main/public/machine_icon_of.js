import machine_icons from './machine_icons.js';

// A machine's icon by its name, what it is drawn as: the inside of a 24x24 stroked svg; a
// server's when nobody said what it is
function machine_icon_of(state, name)
{
    const found = state.remotes.find(v => v.name === name);
    return ((found === undefined) ? undefined : machine_icons[found.kind]) || machine_icons.server;
}

export default machine_icon_of;
