const log_file_chunks = require('./log_file_chunks');

// `[2026-12-30T10:02:11.482Z][`, the head of every line, and then its group and its sender
const HEAD_BYTES = 27;
const LINE_END = '\n'.charCodeAt(0);
const TAG_END = ']'.charCodeAt(0);

// The lines of one daily file of serviceman's own log that some senders wrote, from a place in it
// on (log_file_chunks). Most of a big day is what the programs print, and none of that is made a
// string: two letters of its sender put nearly every line aside. A line counts by its own
// sender alone, whatever a program printed in it.
//
//     senders   their names, nine letters long or longer
//     each      called with every line of theirs, in order, and the place in the file it begins at
//     out       where the last whole line ends, to go on from
async function log_file_find(file, offset, senders, each)
{
    const names = new Set(senders);
    const marks = new Set(senders.map(v => mark_of(v.charCodeAt(0), v.charCodeAt(8))));
    return log_file_chunks(file, offset, function (chunk, chunk_at) {
        let at = 0;

        while (at < chunk.length) {
            const sender_at = chunk.indexOf(TAG_END, at + HEAD_BYTES) + 2;
            const found_at = chunk.indexOf(LINE_END, at);
            const line_end = (found_at === -1) ? chunk.length : found_at;
            if ((sender_at > 1) && (sender_at < line_end) && marks.has(mark_of(chunk[sender_at], chunk[sender_at + 8]))) {
                const line = chunk.toString('utf8', at, line_end);
                const sender = line.slice(sender_at - at, line.indexOf(']', sender_at - at));
                if (names.has(sender)) {
                    each(line, chunk_at + at);
                }
            }
            at = line_end + 1;
        }
    });
}

function mark_of(first, ninth)
{
    return first*256 + ninth;
}

module.exports = log_file_find;
