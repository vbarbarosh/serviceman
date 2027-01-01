const config_file_save = require('./config_file_save');
const config_from_file = require('./config_from_file');
const config_locked = require('./config_locked');
const fs = require('fs');
const log_event = require('./log_event');

// The video card given to an app that has none, since a new version of it asks for one: its entry in
// the config has the card from then on, as if its first version had asked, and the start that follows
// makes its container with it. An app it was taken off by hand stays without: its entry says
// "gpu": false (service_from_form).
//
// Called while nothing of the app runs and nothing starts it (service_hold), right before that version
// does. Its definition is changed where it stands: app_apply_config would put another in its place, in
// the middle of the work on this one.
//
// A card is a wish and no reason to refuse a version: where the config cannot be written, the log says
// why, and the version starts without one. True when it was given, for service_gpu_give.undo.
async function service_gpu_give(app, name)
{
    const service = app.service_by_name[name];

    // Most ask for what their app has by now: those wait for no other change to the config
    if ((service === undefined) || service.devices.includes('gpu')) {
        return false;
    }
    const is_given = await entry_change(app, name, gpu_put);
    if (is_given) {
        log_event(app, 'service_gpu_given', {service: name});
    }
    return is_given;
}

// Taken back from an app whose version that asked for it did not start: the one before never did
service_gpu_give.undo = async function (app, name) {
    if (await entry_change(app, name, gpu_take)) {
        log_event(app, 'service_gpu_taken_back', {service: name});
    }
};

// The app's entry changed by `change(entry)`, which says whether it did, and the devices the app is
// started with after it
async function entry_change(app, name, change)
{
    try {
        return await config_locked(app, () => entry_write(app, name, change));
    }
    catch (error) {
        log_event(app, 'service_gpu_error', {service: name, reason: error.message});
        return false;
    }
}

async function entry_write(app, name, change)
{
    if (app.config.path === undefined) {
        throw new Error('serviceman runs without a config file');
    }
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    const entry = json.services.find(v => (v.name === name));
    if ((entry === undefined) || (change(entry) === false)) {
        return false;
    }
    const {devices} = config_from_file(app, json).services.find(v => (v.name === name));
    await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);

    // Both the next save looks at, to tell which apps it changed (app_apply_config)
    for (const item of [app.service_by_name[name], app.config.services.find(v => (v.name === name))]) {
        item.devices = devices;
    }
    return true;
}

function gpu_put(entry)
{
    const devices = entry.devices || [];
    if ((entry.gpu === false) || devices.includes('gpu')) {
        return false;
    }
    entry.devices = devices.concat(['gpu']);
    return true;
}

function gpu_take(entry)
{
    const devices = entry.devices || [];
    if (devices.includes('gpu') === false) {
        return false;
    }
    entry.devices = devices.filter(v => (v !== 'gpu'));
    if (entry.devices.length === 0) {
        delete entry.devices;
    }
    return true;
}

module.exports = service_gpu_give;
