const service_moves = require('./service_moves');

// Why a config may not be saved while a service moves to another machine, or null: its entry is about
// to be written by the move, and both its machines are at work for it.
//
//     text    the config file as it is on the disk. It is read only while something moves: one broken
//             by hand there is mended by the very save this would refuse
//     after   the config as it would be, as JSON
function service_move_refusal(app, text, after)
{
    const going = Object.values(service_moves(app).going);
    if (going.length === 0) {
        return null;
    }
    const before = JSON.parse(text);
    for (const move of going) {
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
