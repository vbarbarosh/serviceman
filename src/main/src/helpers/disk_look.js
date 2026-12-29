// What stands at a path of a machine's disk (remote_disk), {kind, size, mtime_ms, mode}, or null for
// nothing: a refusal that says so is an answer, any other is thrown
async function disk_look(disk, asked)
{
    try {
        return await disk.stat(asked);
    }
    catch (error) {
        if (/ENOENT|ENOTDIR/.test(error.message)) {
            return null;
        }
        throw error;
    }
}

module.exports = disk_look;
