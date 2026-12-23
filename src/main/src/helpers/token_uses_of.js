const token_uses_counts_read = require('./token_uses_counts_read');

// What is held in memory of the history of one token's uses, made the first time it is asked
// about:
//
//     queue           the lines not on disk yet, {id, text}, id the use's
//     timer           what will put them there (token_use_add)
//     counts_timer    what will write the counts, when the lines went without them
//     lock            one thing at a time with its files (token_uses_locked)
//     files           its files, the oldest first, as token_uses_files read them; null until then
//     begins          the time from which uses go to a new file, the newest one being full; or null
//     counts          its uses by hour (token_uses_count)
//     counts_changed  whether they moved since they were written, at counts_at
//     error_at        when a line of its history last could not be written, and the log said so
function token_uses_of(app, id)
{
    const known = app.token_uses.get(id);
    if (known !== undefined) {
        return known;
    }
    const out = {queue: [], timer: null, counts_timer: null, lock: Promise.resolve(), files: null, begins: null, counts: token_uses_counts_read(app, id), counts_changed: false, counts_at: 0, error_at: 0};
    app.token_uses.set(id, out);
    return out;
}

module.exports = token_uses_of;
