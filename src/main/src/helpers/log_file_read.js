const log_file_chunks = require('./log_file_chunks');

// The lines of one daily file of serviceman's own log from a place in it on (log_file_chunks)
//
//     offset   where to begin, in bytes; 0 for its start
//     each     called with every line, in order
//     out      where the last whole line ends, to go on from
async function log_file_read(file, offset, each)
{
    return log_file_chunks(file, offset, function (chunk) {
        for (const line of chunk.toString('utf8').split('\n')) {
            each(line);
        }
    });
}

module.exports = log_file_read;
