// Loaded into a machine's agent before its own code (NODE_OPTIONS=--require): the disk it has is
// SERVICEMAN_TEST_DISK bytes big, all of it free but for what stands under SERVICEMAN_TEST_DISK_DIR.
// A real disk of that size needs a mount, and a mount needs root
const fs = require('fs');
const path = require('path');

const BLOCK_BYTES = 4096;
const statfsSync = fs.statfsSync;

fs.statfsSync = function (...args) {
    const free = Math.max(0, Number(process.env.SERVICEMAN_TEST_DISK) - bytes_under(process.env.SERVICEMAN_TEST_DISK_DIR));
    return Object.assign(statfsSync.apply(fs, args), {bsize: BLOCK_BYTES, bavail: Math.floor(free/BLOCK_BYTES)});
};

function bytes_under(dir)
{
    if (fs.existsSync(dir) === false) {
        return 0;
    }
    return fs.readdirSync(dir, {recursive: true, withFileTypes: true}).filter(v => v.isFile()).reduce((sum, v) => sum + fs.statSync(path.join(v.parentPath, v.name)).size, 0);
}
