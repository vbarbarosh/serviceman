const fs = require('fs');
const object_from_line = require('../../../helpers/object_from_line');
const path = require('path');
const token_uses_dir = require('./token_uses_dir');
const util = require('util');
const zlib = require('zlib');

const gunzip = util.promisify(zlib.gunzip);
// A packed file whose last piece was cut short still gives every line before it
const GUNZIP_OPTIONS = {finishFlush: zlib.constants.Z_SYNC_FLUSH};
const LINE_BEGIN = '{"id":"';

// The uses one file of a token's history holds, the newest first. One that stayed open has a
// line as it opened and one as it ended, and is the last of them. A line cut short by a disk
// that filled up is passed over, and the one written right after it on the same line is not. A
// file somebody took away by hand holds none.
async function token_uses_file_read(app, id, file)
{
    const bytes = await bytes_read(path.join(token_uses_dir(app, id), file.name));
    if (bytes === null) {
        return [];
    }
    const text = (file.packed ? await gunzip(bytes, GUNZIP_OPTIONS) : bytes).toString('utf8');
    const use_by_id = new Map();
    for (const line of text.split('\n')) {
        const use = use_from_line(line);
        if (use !== null) {
            use_by_id.set(use.id, use);
        }
    }
    return Array.from(use_by_id.values()).sort((a, b) => (a.id < b.id) ? 1 : -1);
}

async function bytes_read(file)
{
    try {
        return await fs.promises.readFile(file);
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
}

function use_from_line(line)
{
    const whole = object_from_line(line);
    const use = (whole === null) ? object_from_line(line.slice(Math.max(0, line.lastIndexOf(LINE_BEGIN)))) : whole;
    return ((use !== null) && (typeof use.id === 'string') && (typeof use.at === 'string') && (typeof use.path === 'string')) ? use : null;
}

module.exports = token_uses_file_read;
