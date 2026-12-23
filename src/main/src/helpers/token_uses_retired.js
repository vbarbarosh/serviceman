const fs = require('fs');
const object_from_line = require('../../../helpers/object_from_line');
const path = require('path');
const token_uses_dir = require('./token_uses_dir');

// The tokens revoked whose history is still there, the last revoked first: each as it was,
// with revoked_at (token_uses_retire)
async function token_uses_retired(app)
{
    let ids = [];
    try {
        ids = await fs.promises.readdir(path.dirname(token_uses_dir(app, 'any')));
    }
    catch {
        return [];
    }
    const tokens = [];
    for (const id of ids) {
        const text = await fs.promises.readFile(path.join(token_uses_dir(app, id), 'token.json'), 'utf8').catch(() => '');
        const token = object_from_line(text);
        if ((token !== null) && (token.id === id) && (typeof token.revoked_at === 'string')) {
            tokens.push(token);
        }
    }
    return tokens.sort((a, b) => (a.revoked_at < b.revoked_at) ? 1 : -1);
}

module.exports = token_uses_retired;
