const fs = require('fs');
const path = require('path');
const token_use_time_from_ms = require('./token_use_time_from_ms');
const token_uses_dir = require('./token_uses_dir');

const RE_FILE = /^(\d{8}_\d{6}_\d{3})\.jsonl(\.gz)?$/;

// The files of a token's history, the oldest first: {time, packed, name, bytes}. `time` is when
// each was begun, its name; a use is in the last file begun before it, so a use is found by its
// id. The newest is plain lines of JSON, one a line; those before it are packed with gzip, and
// `zcat` reads them. Read from the disk once; whoever changes a file then says so in the list
// (token_uses_flush). Asked under the history's lock.
async function token_uses_files(app, id, uses)
{
    if (uses.files !== null) {
        return uses.files;
    }
    const dir = token_uses_dir(app, id);
    const out = [];
    for (const name of (await names_of(dir)).sort()) {
        const found = RE_FILE.exec(name);
        if (found === null) {
            continue;
        }
        const before = out[out.length - 1];
        if ((before !== undefined) && (before.time === found[1])) {
            // Packed whole, and serviceman went down before it took the plain one away
            await fs.promises.rm(path.join(dir, before.name), {force: true});
            out.pop();
        }
        const stat = await fs.promises.stat(path.join(dir, name));
        out.push({time: found[1], packed: (found[2] !== undefined), name, bytes: stat.size});
    }
    const newest = out[out.length - 1];
    if ((newest !== undefined) && newest.packed) {
        uses.begins = token_use_time_from_ms(Date.now());
    }
    uses.files = out;
    return out;
}

// None for a token never used, whose folder is not there
async function names_of(dir)
{
    try {
        return await fs.promises.readdir(dir);
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return [];
        }
        throw error;
    }
}

module.exports = token_uses_files;
