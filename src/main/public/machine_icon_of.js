import machine_icons from './machine_icons.js';

// A machine's drawing by its name, as the Canvas draws it: the inside of a 24x24 stroked svg; a
// server's when nobody said what it is
function machine_icon_of(state, name)
{
    const machines = ((state.canvas === undefined) || (state.canvas === null)) ? [] : state.canvas.machines;
    const found = machines.find(v => v.name === name);
    return ((found === undefined) ? undefined : machine_icons[found.kind]) || machine_icons.server;
}

export default machine_icon_of;
