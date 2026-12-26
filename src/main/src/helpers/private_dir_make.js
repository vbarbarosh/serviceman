const fs = require('fs');
const path = require('path');

const DIR_MODE = 0o700;

// A folder of a token under the state folder, and the one of its kind, token_uses/<id>, read by
// the owner alone. The state folder is there, a token was made in it; nothing makes it again
// once it is gone.
async function private_dir_make(dir)
{
    for (const item of [path.dirname(dir), dir]) {
        try {
            await fs.promises.mkdir(item, {mode: DIR_MODE});
        }
        catch (error) {
            if (error.code !== 'EEXIST') {
                throw error;
            }
        }
    }
}

module.exports = private_dir_make;
