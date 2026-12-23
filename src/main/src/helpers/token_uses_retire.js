const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');
const token_uses_dir = require('./token_uses_dir');
const token_uses_flush = require('./token_uses_flush');
const token_uses_of = require('./token_uses_of');

// A token revoked: whose history it was is written beside it, in token.json, so what a token
// did can still be read once it is gone, when it leaked above all. Its hash is not among it.
// One that was never used has no history, and leaves nothing. A disk that does not take it
// costs the history alone: the token is revoked all the same.
async function token_uses_retire(app, token)
{
    if (token_uses_of(app, token.id).counts.used_at === null) {
        return;
    }
    await token_uses_flush(app, token.id, true);
    const kept = Object.assign({}, token, {revoked_at: new Date().toISOString()});
    delete kept.sha256;
    try {
        await fs.promises.writeFile(path.join(token_uses_dir(app, token.id), 'token.json'), `${JSON.stringify(kept, null, 4)}\n`, {mode: 0o600});
    }
    catch (error) {
        log_event(app, 'token_uses_error', {token: token.id, reason: error.message});
    }
}

module.exports = token_uses_retire;
