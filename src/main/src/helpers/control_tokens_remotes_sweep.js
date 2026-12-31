const control_tokens_read = require('./control_tokens_read');
const control_tokens_write = require('./control_tokens_write');

// The machines the tokens see, kept to the machines there are, once a config is applied: a name
// gone from it leaves every token's list, and a name that is a new machine now is on none until
// the owner ticks it there. The second holds the first where it could not run: a machine taken
// out of the config file by hand while serviceman was stopped. A rename is neither: the tokens
// have its new name before this runs (remote_rename_ties).
//
//     made  the names that are new machines in this config, a rename's new name aside
function control_tokens_remotes_sweep(app, made)
{
    function kept(name) {
        return (name === '*') || ((app.remote_by_name[name] !== undefined) && (made.includes(name) === false));
    }
    const tokens = control_tokens_read(app);
    if (tokens.every(v => v.remotes.every(kept))) {
        return;
    }
    control_tokens_write(app, tokens.map(v => Object.assign({}, v, {remotes: v.remotes.filter(kept)})));
}

module.exports = control_tokens_remotes_sweep;
