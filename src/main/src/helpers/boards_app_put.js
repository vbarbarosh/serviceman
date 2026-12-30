const config_from_file = require('./config_from_file');
const log_event = require('./log_event');

// A new app put beside another: last on every board that has `beside`, on none where no board does.
// A board the config refuses with the app on it stays as it is, and the app is made all the same:
// the app's name under .localhost is something else's on one of its machines (config_from_json).
// The log says which board, and why.
//
//     json    the config file with the app among its services, found good; changed in place
//     name    the new app
//     beside  the app it goes beside, '' for none
function boards_app_put(app, json, name, beside)
{
    for (const board of (json.boards || []).filter(v => (v.apps || []).includes(beside))) {
        const before = board.apps;
        board.apps = before.concat([name]);
        try {
            config_from_file(app, json);
        }
        catch (error) {
            board.apps = before;
            log_event(app, 'board_app_left', {service: name, board: board.name, reason: error.message});
        }
    }
}

module.exports = boards_app_put;
