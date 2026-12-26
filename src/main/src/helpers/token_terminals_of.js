// What is held in memory of the recordings of every token's terminals, made the first time it is
// asked about:
//
//     records       those being made now (terminal_record_begin)
//     writing       the files being written now, by their whole path
//     began         the time in the name of the first part this process began, null for none yet
//     sizes_by_id   what each token's recordings take, {bytes, since}, `since` the time in the
//                   name of the oldest of them
//     times_by_file when what a part shows is shown, {bytes, times}, by its whole path
//                   (terminal_cast_times)
//     reading       what was on the disk before, being added to the sizes; null until it is asked
//                   for (token_terminals_sizes)
//     lock          one line at a time at the end of a commands.log (token_line_add), and
//                   error_at, when one last could not be written and the log said so
//     is_trimming   whether the oldest parts are being taken away now, and trimmed_at, when they
//                   last were (token_terminals_trim)
function token_terminals_of(app)
{
    if (app.token_terminals === undefined) {
        app.token_terminals = {records: new Set(), writing: new Set(), began: null, sizes_by_id: new Map(), times_by_file: new Map(), reading: null, lock: Promise.resolve(), error_at: 0, is_trimming: false, trimmed_at: 0};
    }
    return app.token_terminals;
}

module.exports = token_terminals_of;
