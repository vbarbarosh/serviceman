// An app gone from the config leaves the boards it was on: a board is a page of apps, and the config
// refuses one that names an app that is not there
//
//     json  the config file, changed in place
function boards_app_remove(json, name)
{
    for (const board of (Array.isArray(json.boards) ? json.boards : [])) {
        if ((board !== null) && (typeof board === 'object') && Array.isArray(board.apps)) {
            board.apps = board.apps.filter(v => v !== name);
        }
    }
}

module.exports = boards_app_remove;
