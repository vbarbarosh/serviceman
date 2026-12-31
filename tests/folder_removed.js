const fs = require('fs');

// Whether a test's folder is gone, asked again until it is: a docker command that a killed machine
// had just begun may still write its answer in it, and it is removed once that one has ended
function folder_removed(dir)
{
    try {
        fs.rmSync(dir, {recursive: true, force: true});
        return true;
    }
    catch (error) {
        if (error.code !== 'ENOTEMPTY') {
            throw error;
        }
        return false;
    }
}

module.exports = folder_removed;
