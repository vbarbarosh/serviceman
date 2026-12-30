const app_env_check = require('./app_env_check');
const app_folder_put = require('./app_folder_put');
const doors_tell = require('./doors_tell');
const is_service_up = require('./is_service_up');
const log_event = require('./log_event');
const remote_from_instance = require('./remote_from_instance');
const service_env_kept = require('./service_env_kept');
const service_env_names = require('./service_env_names');
const service_env_settle = require('./service_env_settle');
const service_now = require('./service_now');
const service_restart = require('./service_restart');
const service_start_said = require('./service_start_said');
const service_try_again = require('./service_try_again');

// How many of the last lines a start that failed printed go with the error
const SAID_LINES = 40;

// The variables of a program changed, with no new version of it: {NAME: value}, null for one to take
// away (app_env_read), the rest staying. One that runs is restarted with them, and this waits until it
// answers; one that does not finds them at its next start. Answers the names it has then.
//
// One that does not start with them has the ones before again and is started with those, as a new
// version that fails gives way to the one before (service_replace): a token that expired is not an app
// that is down.
//
// What is thrown carries status, step (check, or start once it was asked to stop) and said, the last
// lines it printed; of a start that failed, kept as well: 'old' when it runs with the ones before,
// null when it does not.
async function app_env_put(app, name, changes)
{
    const service = app.service_by_name[name];
    if (service === undefined) {
        throw app_folder_put.failure(404, 'check', `no app named ${name}`);
    }
    const remote = taken_check(app, service);
    app_env_check(app, remote, service, changes);
    if (JSON.stringify(service_env_kept.merge(app, service, changes)) === JSON.stringify(service_env_kept(app, name) || {})) {
        return service_env_names(app, service);
    }

    // The zip of a new version is not taken meanwhile, nor a second change
    app.files_sending.add(name);
    service.state.work = 'taking its new variables';
    service.state.doing = service.state.work;
    try {
        if (is_service_up(service)) {
            await start_with(app, service, changes);
        }
        else {
            store(app, service, changes);
        }
    }
    finally {
        app.files_sending.delete(name);
        service.state.work = null;
        service.state.doing = null;
    }
    await service_env_settle(app, name);
    const names = Object.keys(changes).sort();
    log_event(app, 'app_env_put', {service: name, set: names.filter(v => (changes[v] !== null)), taken: names.filter(v => (changes[v] === null))});
    return service_env_names(app, service_now(app, service));
}

// The machine it runs on, there to take them, with nothing else under way on it
function taken_check(app, service)
{
    if (service.type !== 'shell') {
        throw app_folder_put.failure(409, 'check', `${service.name} is no program: only one keeps variables`);
    }
    if (app.files_sending.has(service.name)) {
        throw app_folder_put.failure(409, 'check', `${service.name} is taking a zip now: send them again when that is over`);
    }
    if (service.state.work !== null) {
        throw app_folder_put.failure(409, 'check', `${service.name} is busy ${service.state.work}: try again when it is done`);
    }
    const out = remote_from_instance(app, service, service.state.instances[0]);
    if (out.state.phase !== 'online') {
        throw app_folder_put.failure(409, 'check', `${out.name} is offline`);
    }
    return out;
}

async function start_with(app, service, changes)
{
    const before = service_env_kept.change(app, service, changes);
    doors_tell(app);
    try {
        await service_restart(app, service, 'its variables were changed');
    }
    catch (error) {
        // Read first: what it printed of the new ones is masked while they are the ones kept
        const said = await service_start_said(app, service, SAID_LINES);
        const back_error = await start_before(app, service, before);
        const back = (back_error === null) ? 'and runs with the ones before again' : `nor with the ones before again (${reason_said(service, back_error)})`;
        throw Object.assign(app_folder_put.failure(502, 'start', `${service.name} did not start with its new variables, ${back}: ${reason_said(service, error.message)}`, said), {kept: (back_error === null) ? 'old' : null});
    }
}

// The ones before again, and the program started with them: null once it runs, or why it does not
async function start_before(app, service, before)
{
    if (app.service_by_name[service.name] === undefined) {
        return 'it is not in the config any more';
    }
    service_env_kept.write(app, service.name, before);
    doors_tell(app);
    try {
        await service_restart(app, service, 'its new variables failed');
        return null;
    }
    catch (error) {
        return error.message;
    }
}

// A reason without the program's name before it, which the line has already
function reason_said(service, text)
{
    return text.startsWith(`${service.name}: `) ? text.slice(service.name.length + 2) : text;
}

// Kept for its next start, which is serviceman's: a machine's door wakes no program that has changed since
function store(app, service, changes)
{
    service_env_kept.change(app, service, changes);
    doors_tell(app);

    // What it gave up on before may be what these are for
    service_try_again(app, service);
}

module.exports = app_env_put;
