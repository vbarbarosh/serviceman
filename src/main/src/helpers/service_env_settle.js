const app_apply_config = require('./app_apply_config');
const config_file_save = require('./config_file_save');
const config_from_file = require('./config_from_file');
const config_locked = require('./config_locked');
const fs = require('fs');
const log_event = require('./log_event');
const service_env_kept = require('./service_env_kept');

// The variables of a call that a program runs with now, taken out of its entry in the config where
// it had them too: the ones kept for it are the only ones. What it is started with is the same
// before and after (service_with_env_kept), so what runs goes on, and a config that cannot be
// written is a line in the log.
async function service_env_settle(app, name)
{
    try {
        await config_locked(app, () => settle(app, name));
    }
    catch (error) {
        log_event(app, 'app_env_settle_error', {service: name, reason: error.message});
    }
}

async function settle(app, name)
{
    const service = app.service_by_name[name];
    const kept = service_env_kept(app, name);
    if ((service === undefined) || (kept === null) || (app.config.path === undefined) || (Object.keys(kept).some(v => Object.hasOwn(service.env, v)) === false)) {
        return;
    }
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    const entry = json.services.find(v => (v.name === name));
    entry.env = Object.fromEntries(Object.entries(entry.env).filter(v => (Object.hasOwn(kept, v[0]) === false)));
    if (Object.keys(entry.env).length === 0) {
        delete entry.env;
    }
    const config = config_from_file(app, json);
    await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);
    await app_apply_config(app, config);

    // The config has none of them any more, so a name taken away needs no mark
    service_env_kept.write(app, name, Object.fromEntries(Object.entries(kept).filter(v => (v[1] !== null))));
}

module.exports = service_env_settle;
