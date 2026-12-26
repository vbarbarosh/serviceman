const fs = require('fs');
const path = require('path');
const token_terminals_dir = require('./token_terminals_dir');

// Every part of every recording on the disk, the oldest first: {id, use_id, time, file, bytes},
// `id` its token's, `file` its whole path; those of one token when `id` is given
async function token_terminals_read(app, id = null)
{
    const parts = [];
    const ids = (id === null) ? await names_of(path.dirname(token_terminals_dir(app, 'any'))) : [id];
    for (const item of ids) {
        const dir = token_terminals_dir(app, item);
        for (const name of await names_of(dir)) {
            const found = token_terminals_dir.RE_PART.exec(name);
            const file = path.join(dir, name);
            const bytes = (found === null) ? null : await bytes_of(file);
            if (bytes !== null) {
                parts.push({id: item, use_id: found[1], time: found[2], file, bytes});
            }
        }
    }
    return parts.sort((a, b) => (a.time < b.time) ? -1 : 1);
}

// None for a folder that is not there: nothing was recorded
async function names_of(dir)
{
    try {
        return await fs.promises.readdir(dir);
    }
    catch (error) {
        if ((error.code === 'ENOENT') || (error.code === 'ENOTDIR')) {
            return [];
        }
        throw error;
    }
}

// Null for one that went since its folder was read
async function bytes_of(file)
{
    try {
        return (await fs.promises.stat(file)).size;
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
}

module.exports = token_terminals_read;
