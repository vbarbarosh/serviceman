const app_env_read = require('./app_env_read');
const app_kind_sent = require('./app_kind_sent');
const app_token_refusal = require('./app_token_refusal');
const service_env_kept = require('./service_env_kept');
const service_env_names = require('./service_env_names');
const token_sees_service = require('./token_sees_service');

// The variables that the app `name` lacks and the app `from` has, for a call that says to take them
// from there: {env, left}, env as app_env_read gives a call's, with its own changes over what is
// copied. Whoever may send a new version of `from` may take them, since a version reads them anyway;
// anybody else, and an app that is no app folder run in an image, is refused as app_folder_put throws.
//
//     name     the app they are for, there already or not yet
//     changes  what the call itself says of them (app_env_read)
//
//     env      a value is here for who keeps it and starts the app with it, and goes to nobody else
//     left     the names `from` has that were not copied: what a database or a folder it picked fills,
//              and what the variables of a call may not be
function app_env_of(app, token, name, from, changes)
{
    const source = source_checked(app, token, from);
    const service = app.service_by_name[name];
    const has = ((service === undefined) ? [] : service_env_names(app, service)).concat(Object.keys(changes));
    const picked = service_env_names.picked(source);
    const kept = service_env_kept(app, from) || {};
    const env = Object.create(null);
    const left = [];
    for (const item of service_env_names(app, source).filter(v => (has.includes(v) === false))) {
        // One of the config may be a number there, which docker is given as its text
        const value = Object.hasOwn(kept, item) ? kept[item] : String(source.env[item]);
        if (picked.includes(item) || (app_env_read.refusal(item, value) !== '')) {
            left.push(item);
            continue;
        }
        env[item] = value;
    }
    return {env: Object.assign(env, changes), left};
}

function source_checked(app, token, from)
{
    const out = app.service_by_name[from];
    if (out === undefined) {
        throw failure(404, `No app named ${from}`);
    }
    const refused = app_token_refusal(app, token, from, 'copy the variables of');
    if (refused !== null) {
        throw failure(403, `the token ${JSON.stringify(token.label)} ${refused}`);
    }
    if (token_sees_service(token, out) === false) {
        throw failure(403, `the token ${JSON.stringify(token.label)} may not copy the variables of ${from}: it runs on a remote the token does not see`);
    }
    if (app_kind_sent(out) !== 'folder') {
        throw failure(409, `${from} is not an app folder`);
    }

    // They go to its new name on the way, and for a moment neither has them
    if (app.apps_renaming.has(from)) {
        throw failure(409, 'Busy: rename in progress');
    }
    return out;
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status, step: 'check', said: []});
}

module.exports = app_env_of;
