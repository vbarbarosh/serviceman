const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');

const FILE = 'remotes_linked.json';

// How each machine's link stood last: 'never' for one only named so far, whose agent has not
// dialled in yet, 'up' for one whose agent is dialled in, else when it went, in ms. Kept in the
// state folder, so a serviceman that starts again says since when a machine is away, and does not
// say of one it still waits for that it went.
//
//     stood    how it stands now, written down when that is news; null for a machine taken out of
//              the config; left out, nothing is written
//     ->       how it stood last; undefined where nothing was kept of it: it was there before this
//              was, or was written into the config by hand
function remote_linked_known(app, name, stood)
{
    const kept = linked_of(app);
    if ((stood === undefined) || (stood === kept[name]) || ((stood === null) && (kept[name] === undefined))) {
        return kept[name];
    }
    if (stood === null) {
        delete kept[name];
    }
    else {
        kept[name] = stood;
    }

    // A disk that is full or read-only costs what is kept, not the machine's link
    try {
        const file = path.join(app.state_dir, FILE);
        fs.mkdirSync(path.dirname(file), {recursive: true});
        fs.writeFileSync(`${file}.new`, `${JSON.stringify(kept, null, 4)}\n`);
        fs.renameSync(`${file}.new`, file);
    }
    catch (error) {
        log_event(app, 'remotes_linked_write_error', {remote: name, reason: error.message});
    }
    return kept[name];
}

function linked_of(app)
{
    if (app.remotes_linked === undefined) {
        app.remotes_linked = Object.create(null);
        try {
            Object.assign(app.remotes_linked, JSON.parse(fs.readFileSync(path.join(app.state_dir, FILE), 'utf8')));
        }
        catch (error) {
            if (error.code !== 'ENOENT') {
                log_event(app, 'remotes_linked_read_error', {reason: error.message, then: 'no machine is known to be away until its agent dials in again'});
            }
        }
    }
    return app.remotes_linked;
}

module.exports = remote_linked_known;
