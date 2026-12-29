const log_event = require('./log_event');
const secrets_read = require('./secrets_read');
const secrets_write = require('./secrets_write');

// The variables kept for a service out of the config, beside its secrets (secrets_read):
// {NAME: value}, or null for a service that has none. A value goes over the one the config has under
// that name; null in place of one is a name taken away that the config still has, for as long as it
// has it (service_env_settle).
function service_env_kept(app, name)
{
    const kept = secrets_read(app).env[name];
    return (kept === undefined) ? null : kept;
}

// All of them written again, by name, in place of those kept before; null forgets them
service_env_kept.write = function (app, name, env) {
    const secrets = secrets_read(app);
    const names = (env === null) ? [] : Object.keys(env).sort();
    if ((names.length === 0) && (secrets.env[name] === undefined)) {
        return;
    }
    delete secrets.env[name];
    if (names.length > 0) {
        secrets.env[name] = Object.fromEntries(names.map(v => [v, env[v]]));
    }
    secrets_write(app, secrets);
};

// What would be kept with `changes` made, {NAME: value} with null for a name to take away: they go
// over those kept, and the rest stay
service_env_kept.merge = function (app, service, changes) {
    const out = Object.assign(Object.create(null), service_env_kept(app, service.name));
    for (const name of Object.keys(changes)) {
        if ((changes[name] === null) && (Object.hasOwn(service.env, name) === false)) {
            delete out[name];
            continue;
        }
        out[name] = changes[name];
    }
    return out;
};

// The changes made; gives back what was kept before, for service_env_kept.write to undo them with
service_env_kept.change = function (app, service, changes) {
    const out = service_env_kept(app, service.name);
    service_env_kept.write(app, service.name, service_env_kept.merge(app, service, changes));
    return out;
};

// Kept to the services there are, once a config is applied: those of a name gone from it are
// forgotten, and those of a name that is a new service now, unless a call is making it
// (app_folder_put), so that no app is started with what another was given. A rename took them along
// before (service_rename_ties).
//
//     made  the names that are new services in this config
service_env_kept.sweep = function (app, made) {
    const names = new Set(app.services.map(v => v.name).filter(v => (made.includes(v) === false)));
    const secrets = secrets_read(app);
    const gone = Object.keys(secrets.env).filter(v => (names.has(v) === false) && (app.apps_making[v] === undefined));
    if (gone.length === 0) {
        return;
    }
    for (const name of gone) {
        delete secrets.env[name];
        log_event(app, 'app_env_forgotten', {service: name});
    }
    secrets_write(app, secrets);
};

module.exports = service_env_kept;
