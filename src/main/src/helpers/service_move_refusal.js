const service_moves = require('./service_moves');

// Why a config may not be saved while a service moves to another machine, or null: its entry is about
// to be written by the move, and both its machines are at work for it. `before` and `after` are the
// config file as JSON, as it is and as it would be.
function service_move_refusal(app, before, after)
{
    for (const move of Object.values(service_moves(app).going)) {
        const [was, now] = [before, after].map(v => JSON.stringify((v.services || []).find(vv => vv.name === move.service)));
        if (was !== now) {
            return `${move.service} is on its way to ${move.to}: change it once it is there, or stop the move first`;
        }
        const gone = [move.from, move.to].find(v => ((after.remotes || []).some(vv => vv.name === v) === false));
        if (gone !== undefined) {
            return `${move.service} is on its way from ${move.from} to ${move.to}: ${gone} stays until it is there`;
        }
    }
    return null;
}

module.exports = service_move_refusal;
