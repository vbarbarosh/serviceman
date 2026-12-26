const path = require('path');

// A file or a folder of the state folder as a person at serviceman's own folder types it:
// data/logs/20261223.log; one that is somewhere else, whole
function state_place_said(app, full)
{
    const place = path.relative(path.dirname(app.state_dir), full);
    return place.startsWith('..') ? full : place;
}

module.exports = state_place_said;
