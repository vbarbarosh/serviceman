const fs = require('fs');
const log_event = require('./log_event');
const token_uses_dir = require('./token_uses_dir');
const token_uses_retired = require('./token_uses_retired');

// How long the history of a revoked token is kept: long enough to be asked what it did
const RETIRED_KEEP_MS = 90*24*3600*1000;

// The histories of tokens revoked long ago, taken off the disk
async function token_uses_sweep(app)
{
    for (const token of await token_uses_retired(app)) {
        if ((Date.now() - Date.parse(token.revoked_at)) > RETIRED_KEEP_MS) {
            await fs.promises.rm(token_uses_dir(app, token.id), {recursive: true, force: true});
            app.token_uses.delete(token.id);
            log_event(app, 'token_uses_dropped', {token: token.id, label: token.label, revoked_at: token.revoked_at});
        }
    }
}

module.exports = token_uses_sweep;
