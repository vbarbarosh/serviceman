const remote_candidates = require('./remote_candidates');
const service_moves = require('./service_moves');

// How a service stands with moves to other machines, for its page:
//
//     going   {from, to, step, said, reason, bytes}, the one it is on (service_move): step as it says
//             it; said, what it waits for, '' for nothing; reason, why it goes back, '' until it does
//     ended   {ok, from, to, at, reason, lines}, how its last one ended, until it is put away
//     left    [{machine, at, bytes, paths, error}], what of it is on a machine it does not run on
//
// Each null, or an empty list, for none.
function service_move_view(app, name)
{
    const moves = service_moves(app);
    const move = moves.going[name];

    // Put back by hand on a machine it had left, it runs from what is there: nothing of that is left
    const runs_on = remote_candidates(app, app.service_by_name[name]).map(v => v.name);
    const left = (moves.left[name] || []).filter(v => (runs_on.includes(v.machine) === false)).map(function (v) {
        const own = v.things.filter(vv => vv.kind !== 'outside');
        const known = own.map(vv => vv.bytes).filter(vv => vv !== null);
        return {machine: v.machine, at: v.at, bytes: known.reduce((sum, vv) => sum + vv, 0), paths: own.map(vv => ((vv.path === undefined) ? `the volume ${vv.volume}` : vv.path)), error: v.error || ''};
    });
    return {
        going: (move === undefined) ? null : {from: move.from, to: move.to, step: move.step, said: move.said, reason: move.reason || '', bytes: move.bytes},
        ended: moves.ended[name] || null,
        left: left.filter(v => v.paths.length > 0),
    };
}

module.exports = service_move_view;
