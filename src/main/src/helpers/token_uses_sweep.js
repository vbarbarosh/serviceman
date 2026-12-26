const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');
const token_terminals_dir = require('./token_terminals_dir');
const token_terminals_of = require('./token_terminals_of');
const token_uses_dir = require('./token_uses_dir');
const token_uses_retired = require('./token_uses_retired');

// How long the history of a revoked token is kept: long enough to be asked what it did
const RETIRED_KEEP_MS = 90*24*3600*1000;

// The histories of tokens revoked long ago, taken off the disk, and the recordings of their
// terminals before them: once the history is gone, nothing says whose they were
async function token_uses_sweep(app)
{
    for (const token of await token_uses_retired(app)) {
        if ((Date.now() - Date.parse(token.revoked_at)) > RETIRED_KEEP_MS) {
            await recordings_drop(app, token.id);
            await fs.promises.rm(token_uses_dir(app, token.id), {recursive: true, force: true});
            app.token_uses.delete(token.id);
            log_event(app, 'token_uses_dropped', {token: token.id, label: token.label, revoked_at: token.revoked_at});
        }
    }
}

async function recordings_drop(app, id)
{
    const dir = token_terminals_dir(app, id);
    const {sizes_by_id, times_by_file} = token_terminals_of(app);
    await fs.promises.rm(dir, {recursive: true, force: true});
    sizes_by_id.delete(id);
    for (const file of Array.from(times_by_file.keys()).filter(v => (path.dirname(v) === dir))) {
        times_by_file.delete(file);
    }
}

module.exports = token_uses_sweep;
