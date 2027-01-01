const remote_candidates = require('./remote_candidates');
const service_moves = require('./service_moves');
const services_held = require('./services_held');

// How a service stands with moves to other machines, for its page:
//
//     going   {from, to, steps, step, step_ms, said, stopped, reason, bytes}, the one it is on
//             (service_move): the steps there are for it to do, the one it is in and how long it has been
//             there, null where that is not known; said, what it waits for, '' for nothing; stopped, a
//             person ended it, and it goes back as soon as this step lets it; reason, why it goes back,
//             '' until it does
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
        going: (move === undefined) ? null : {
            from: move.from,
            to: move.to,
            steps: steps_of(app, move),
            step: move.step,
            step_ms: (move.step_at === undefined) ? null : Date.now() - move.step_at,
            said: move.said,
            stopped: move.stopped,
            reason: move.reason || '',
            bytes: move.bytes,
        },
        ended: moves.ended[name] || null,
        left: left.filter(v => v.paths.length > 0),
    };
}

// Those with nothing to do are left out, but for the one it is in: no image to fetch, nothing to stop,
// no files to copy, and no start of one that was stopped by hand
function steps_of(app, move)
{
    const does = {
        images: (move.images.length > 0),
        stopping: move.up,
        copying: move.things.some(v => v.bring),
        setting: true,
        starting: (services_held(app).has(move.service) === false),
    };
    return Object.keys(does).filter(v => (does[v] || (v === move.step)));
}

module.exports = service_move_view;
