import machine_tiles from './machine_tiles.js';

// The machines a shared folder can be mounted on, as a form's tiles (machine_tile): each says
// its free disk and its memory, or, in `why`, why it cannot take one
//
//     machines    the machines as GET /api/v1/shared-folders has them: {name, phase, mount_why}
//     state       the status, for their numbers
function shared_machine_tiles(machines, state)
{
    return machine_tiles(state, true).map(function (tile) {
        const found = machines.find(v => v.name === tile.value);
        const why = ((found !== undefined) && (found.phase === 'online') && (found.mount_why !== null)) ? found.mount_why : '';
        return Object.assign(tile, {why}, (why === '') ? {} : {lines: [tile.lines[0], why], meter: null, away: true});
    });
}

export default shared_machine_tiles;
