const fs = require('fs');

const CHUNK_BYTES = 1024*1024;

// The lines of one daily file of serviceman's own log (log_write) from a place in it on, a
// megabyte at a time: a day of hundreds of them holds nothing else up. A line still being
// written is left for the next time. A file that is not there has no lines.
//
//     offset   where to begin, in bytes; 0 for its start
//     each     called with every line, in order
//     out      where the last whole line ends, to go on from
async function log_file_read(file, offset, each)
{
    let handle;
    try {
        handle = await fs.promises.open(file);
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return 0;
        }
        throw error;
    }
    try {
        let at = offset;

        const {size} = await handle.stat();
        while (at < size) {
            const chunk = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, size - at));
            const {bytesRead} = await handle.read(chunk, 0, chunk.length, at);
            const end = chunk.subarray(0, bytesRead).lastIndexOf('\n');
            if (end === -1) {
                break;
            }
            for (const line of chunk.toString('utf8', 0, end).split('\n')) {
                each(line);
            }
            at += end + 1;
        }
        return at;
    }
    finally {
        await handle.close();
    }
}

module.exports = log_file_read;
