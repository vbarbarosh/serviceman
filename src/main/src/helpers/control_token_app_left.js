const control_tokens_read = require('./control_tokens_read');
const control_tokens_write = require('./control_tokens_write');

// Whether the folder an app left on a remote as it was removed is this token's to take back: that of
// an app it made, by the note kept with it then (apps_left, control_tokens_apps_sweep). The token is
// read as it is now, and the owner, who keeps no notes, takes none back.
function control_token_app_left(app, token, remote, folder)
{
    const now = (token === undefined) ? undefined : control_tokens_read(app).find(v => (v.id === token.id));
    return (now !== undefined) && (now.apps_left || []).some(v => is_of(v, remote, folder));
}

// The folder is an app's again, or is not there any more: whoever had it noted has it no longer
control_token_app_left.forget = function (app, remote, folder) {
    const tokens = control_tokens_read(app);
    if (tokens.every(v => ((v.apps_left || []).some(vv => is_of(vv, remote, folder)) === false))) {
        return;
    }
    control_tokens_write(app, tokens.map(v => (v.apps_left === undefined) ? v : Object.assign({}, v, {apps_left: v.apps_left.filter(vv => (is_of(vv, remote, folder) === false))})));
};

function is_of(left, remote, folder)
{
    return (left.remote === remote) && (left.folder === folder);
}

module.exports = control_token_app_left;
