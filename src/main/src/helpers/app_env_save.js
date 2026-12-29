const app_env_check = require('./app_env_check');
const app_env_read = require('./app_env_read');
const doors_tell = require('./doors_tell');
const is_service_up = require('./is_service_up');
const log_event = require('./log_event');
const remote_from_instance = require('./remote_from_instance');
const service_env_kept = require('./service_env_kept');
const service_env_store = require('./service_env_store');

// One of the variables kept for a program, typed over on its page, or taken away with null, which
// one gone already is too. Nothing is restarted for it (app_env_put does that): what runs goes on with
// the one before, and the next start has it. So has one kept while its machine is away.
//
// Throws, with a status, what is wrong with the value, and for a name that is not kept for it.
async function app_env_save(app, service, name, value)
{
    const kept = service_env_kept(app, service.name) || {};
    const is_there = (kept[name] !== undefined) && (kept[name] !== null);
    if ((is_there === false) && (value === null)) {
        return;
    }
    if (is_there === false) {
        throw Object.assign(new Error(`no variable ${name} is kept for ${service.name}`), {status: 404});
    }
    if ((service.state.work !== null) || app.files_sending.has(service.name)) {
        throw Object.assign(new Error(`${service.name} is busy ${service.state.work || 'taking a zip'}: try again when it is done`), {status: 409});
    }
    const remote = remote_from_instance(app, service, service.state.instances[0]);
    const changes = app_env_read(Buffer.from(JSON.stringify({[name]: value})));
    if (value !== null) {
        app_env_check(app, remote, service, changes);
    }
    if (is_service_up(service) || (remote.state.phase !== 'online')) {
        service_env_kept.change(app, service, changes);
        doors_tell(app);
    }
    else {
        await store(app, remote, service, changes);
    }
    log_event(app, 'app_env_save', {service: service.name, variable: name, taken: (value === null)});
}

// One that sleeps, with nothing else done to it meanwhile
async function store(app, remote, service, changes)
{
    service.state.work = 'taking its new variables';
    try {
        await service_env_store(app, remote, service, changes);
    }
    finally {
        service.state.work = null;
    }
}

module.exports = app_env_save;
