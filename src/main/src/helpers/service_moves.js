const fs = require('fs');
const path = require('path');

const FILE_MODE = 0o600;

// The moves of services to other machines (service_move), by service, kept in moves.json beside
// serviceman's other state: a restart goes on with one under way, and the page still says how the
// last one ended and what an old machine holds.
//
//     going   {<service>: the move as service_move wrote it down}
//     ended   {<service>: {ok, from, to, at, reason, lines}}, until it is put away or moves again;
//             lines, the last it said where it did not start
//     left    {<service>: [{machine, at, compose, project, things: [{path or volume, bytes}], error}]},
//             what it had on a machine it moved from, or what a move given up left on the one it was
//             to go to, until it is deleted there or told to stay
//
// service_moves(app)                       the three, as they are now
// service_moves.write(app)                 after a change of them
// service_moves.left_of(app, name, machine)   the things of it left on that machine, [] for none
// service_moves.rename(app, before, after)    a service's new name
// service_moves.forget(app, name)          a service that is gone from the config
// service_moves.dir_of(app, name)          where the copies of its move keep how far they are
function service_moves(app)
{
    if (app.moves === undefined) {
        const kept = read(app);
        app.moves = {going: kept.going || {}, ended: kept.ended || {}, left: kept.left || {}};
    }
    return app.moves;
}

// Written whole and then moved in, so a crash never leaves half a file
service_moves.write = function (app) {
    const file = path.resolve(app.state_dir, 'moves.json');
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(service_moves(app), null, 4)}\n`, {mode: FILE_MODE});
    fs.renameSync(`${file}.tmp`, file);
};

service_moves.left_of = function (app, name, machine) {
    return (service_moves(app).left[name] || []).filter(v => v.machine === machine).flatMap(v => v.things);
};

service_moves.rename = function (app, before, after) {
    const moves = service_moves(app);
    const kinds = ['ended', 'left'].filter(v => moves[v][before] !== undefined);
    for (const kind of kinds) {
        moves[kind][after] = moves[kind][before];
        delete moves[kind][before];
    }
    if (kinds.length > 0) {
        service_moves.write(app);
    }
};

service_moves.forget = function (app, name) {
    const moves = service_moves(app);
    const kinds = ['ended', 'left'].filter(v => moves[v][name] !== undefined);
    for (const kind of kinds) {
        delete moves[kind][name];
    }
    if (kinds.length > 0) {
        service_moves.write(app);
    }
};

service_moves.dir_of = function (app, name) {
    return path.resolve(app.state_dir, 'moves', name);
};

function read(app)
{
    try {
        return JSON.parse(fs.readFileSync(path.resolve(app.state_dir, 'moves.json'), 'utf8')) || {};
    }
    catch {
        return {};
    }
}

module.exports = service_moves;
