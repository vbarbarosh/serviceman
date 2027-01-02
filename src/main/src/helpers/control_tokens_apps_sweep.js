const app_kind_sent = require('./app_kind_sent');
const control_tokens_read = require('./control_tokens_read');
const control_tokens_write = require('./control_tokens_write');
const remote_candidates = require('./remote_candidates');

// The apps the tokens made, kept to the apps there are, once a config is applied: a name gone
// from it leaves every token's list, so an app made under it later is not taken for theirs; and
// a name that is a new service now, made by the owner or by a token, is nobody's until its
// maker puts it on its own list (control_token_app_made). The second holds the first where it
// could not run: an app removed by hand from the config file while serviceman was stopped. A
// rename is neither: its new name carries the old one's place on the lists before this runs
// (service_rename_ties).
//
// An app folder removed leaves its folder on its remote, and the token that made it keeps a note of
// whose that is (apps_left), to take it back with (control_token_app_left). A folder has one note at
// most, and none once a service runs in it. An app that a call is making now (app_folder_put) changes
// no note, neither as it comes into the config nor as it goes from it again: the call sees to it.
//
//     made     the names that are new services in this config, the new names of renames aside
//     removed  the services that are gone from it, renames aside
function control_tokens_apps_sweep(app, made, removed)
{
    const names = new Set(app.services.map(v => v.name));
    function kept(name) {
        return names.has(name) && (made.includes(name) === false);
    }
    function folders_of(services) {
        return services.filter(v => (typeof v.cwd === 'string') && (app.apps_making[v.name] === undefined)).flatMap(v => remote_candidates(app, v).map(vv => ({name: v.name, remote: vv.name, folder: v.cwd.replace(/\/+$/, '')})));
    }
    const left = folders_of(removed.filter(v => (app_kind_sent(v) === 'folder')));
    const taken = folders_of(app.services);
    function swept(token) {
        const made_by_it = Array.isArray(token.apps) ? token.apps : [];
        const noted = (token.apps_left || []).filter(v => (is_among(left, v) === false)).concat(left.filter(v => made_by_it.includes(v.name))).filter(v => (is_among(taken, v) === false));
        return Object.assign({}, token, (token.apps === undefined) ? {} : {apps: made_by_it.filter(kept)}, ((token.apps_left === undefined) && (noted.length === 0)) ? {} : {apps_left: noted});
    }
    const tokens = control_tokens_read(app);
    const next = tokens.map(swept);
    if (JSON.stringify(next) !== JSON.stringify(tokens)) {
        control_tokens_write(app, next);
    }
}

function is_among(notes, {remote, folder})
{
    return notes.some(v => (v.remote === remote) && (v.folder === folder));
}

module.exports = control_tokens_apps_sweep;
