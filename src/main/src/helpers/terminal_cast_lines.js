const fs = require('fs');
const util = require('util');
const zlib = require('zlib');

const gunzip = util.promisify(zlib.gunzip);
// A part being written, or left by a serviceman that was killed, has no end: it gives what it has
const GUNZIP_OPTIONS = {finishFlush: zlib.constants.Z_SYNC_FLUSH};

// The lines of one part of a recording (terminal_cast_begin), its header first, unpacked. A line
// cut short at the end of the file is no line yet, and is left out; none for a file that is gone.
async function terminal_cast_lines(file)
{
    let bytes;
    try {
        bytes = await fs.promises.readFile(file);
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return [];
        }
        throw error;
    }
    const lines = (await gunzip(bytes, GUNZIP_OPTIONS)).toString('utf8').split('\n');
    lines.pop();
    return lines;
}

module.exports = terminal_cast_lines;
