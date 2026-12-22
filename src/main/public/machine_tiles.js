import machine_card from './machine_card.js';

// Every machine there is as a form's tile (machine_tile), from the status. disk true says how
// much of its disk is free, for what keeps files there, in place of how many services it runs
function machine_tiles(state, disk)
{
    const canvas = ((state.canvas === undefined) || (state.canvas === null)) ? [] : state.canvas.machines;
    const kinds = Object.fromEntries(canvas.map(v => [v.name, v.kind]));
    return state.remotes.map(v => machine_card(v, kinds[v.name], state.services.filter(vv => (vv.remotes || []).includes(v.name)).length, disk));
}

export default machine_tiles;
