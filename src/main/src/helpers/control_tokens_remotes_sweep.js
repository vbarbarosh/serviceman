const control_tokens_read = require('./control_tokens_read');
const control_tokens_write = require('./control_tokens_write');

// The remotes the tokens see, kept to the remotes there are, once a config is applied: a name
// gone from it leaves every token's list, and a name that is a new remote now is on none until
// the owner ticks it there. The second holds the first where it could not run: a remote taken
// out of the config file by hand while serviceman was stopped. A rename is neither: the tokens
// have its new name before this runs (remote_rename_ties). So are the folders that their apps left on
// those remotes (apps_left): one of another remote is not the same.
//
//     made  the names that are new remotes in this config, a rename's new name aside
function control_tokens_remotes_sweep(app, made)
{
    function kept(name) {
        return (name === '*') || ((app.remote_by_name[name] !== undefined) && (made.includes(name) === false));
    }
    const tokens = control_tokens_read(app);
    if (tokens.every(v => v.remotes.concat((v.apps_left || []).map(vv => vv.remote)).every(kept))) {
        return;
    }
    control_tokens_write(app, tokens.map(v => Object.assign({}, v, {remotes: v.remotes.filter(kept)}, (v.apps_left === undefined) ? {} : {apps_left: v.apps_left.filter(vv => kept(vv.remote))})));
}

module.exports = control_tokens_remotes_sweep;
