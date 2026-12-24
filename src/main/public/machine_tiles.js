import machine_card from './machine_card.js';

// Every machine there is as a form's tile (machine_tile), from the status. disk true says how
// much of its disk is free, for what keeps files there, in place of how many services it runs
function machine_tiles(state, disk)
{
    return state.remotes.map(v => machine_card(v, v.kind, state.services.filter(vv => (vv.remotes || []).includes(v.name)).length, disk));
}

export default machine_tiles;
