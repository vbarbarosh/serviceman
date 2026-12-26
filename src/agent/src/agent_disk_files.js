const agent_root_ask = require('./agent_root_ask');
const fs = require('fs');
const path = require('path');

// A file is named from this share of its folder on: of ten thousand photos no one fills the
// disk, of a folder of logs the one that grew does. So a folder names a hundred at most.
const NAMED_SHARE = 0.01;
// The files asked for their size at once
const AT_ONCE = 64;
// stat counts a file's blocks in these whatever the disk's own are, and so does du
const BLOCK = 512;

// The files lying in one folder of a count, read now, since what fills a disk is often one
// file: the biggest by name, biggest first, and the smaller ones as one number. The count itself
// has only what they take together (`files`, of the `total` it found in the folder): what of
// that is there no more is `files_gone`, for a count is kept for an hour. A size is what the file
// takes on the disk, as du says it, and links how many names it has: du counts such a file once,
// under the name it met first. Only names and sizes: nothing is read out of a file.
//
// The agent's own user reads the folder; one it may not open is read by the root half, where the
// machine has it. Nulls where neither can, the folder's own size is still said; and where the
// folder itself is there no more, which gone says.
//
//     params = {path, total, files}
//     {files_named: [{name, size, links}], files_rest: {count, size}, files_gone, gone}
async function agent_disk_files(params, options)
{
    const out = {files_named: null, files_rest: null, files_gone: 0, gone: false};
    try {
        return await agent_disk_files_read(params);
    }
    catch (error) {
        if (['EACCES', 'EPERM'].includes(error.code) === false) {
            out.gone = ['ENOENT', 'ENOTDIR'].includes(error.code);
            return out;
        }
    }
    try {
        return await agent_root_ask(options, 'disk_files', params);
    }
    catch {
        // No root half, one from before this, or the folder is gone meanwhile
        return out;
    }
}

async function agent_disk_files_read(params)
{
    if (path.isAbsolute(String(params.path)) === false) {
        throw new Error('path: a folder from the root, /var');
    }
    const own = await fs.promises.lstat(params.path);
    const entries = (await fs.promises.readdir(params.path, {withFileTypes: true})).filter(v => (v.isDirectory() === false));
    const files = [];
    const met = new Set();
    let now = own.blocks*BLOCK;
    for (let i = 0; i < entries.length; i += AT_ONCE) {
        const names = entries.slice(i, i + AT_ONCE).map(v => v.name);
        const stats = await Promise.all(names.map(v => stat_of(path.join(params.path, v))));
        for (const [at, stat] of stats.entries()) {
            // Another disk's file, mounted over this one, is not in the count (du -x)
            if ((stat === null) || (stat.dev !== own.dev)) {
                continue;
            }
            const size = stat.blocks*BLOCK;
            if ((stat.nlink === 1) || (met.has(stat.ino) === false)) {
                met.add(stat.ino);
                now += size;
            }
            if (stat.isFile()) {
                files.push({name: names[at], size, links: stat.nlink});
            }
        }
    }
    files.sort((a, b) => (b.size - a.size) || a.name.localeCompare(b.name));

    // Files that came since the count make the folder bigger than it says
    const least = Math.max(1, Math.max(params.total, now)*NAMED_SHARE);
    const rest = files.filter(v => (v.size < least));
    const gone = params.files - now;
    return {
        files_named: files.filter(v => (v.size >= least)),
        files_rest: {count: rest.length, size: rest.reduce((sum, v) => sum + v.size, 0)},
        files_gone: (gone >= least) ? gone : 0,
        gone: false,
    };
}

// null for one that went since its folder was read
async function stat_of(file)
{
    try {
        return await fs.promises.lstat(file);
    }
    catch {
        return null;
    }
}

agent_disk_files.read = agent_disk_files_read;

module.exports = agent_disk_files;
