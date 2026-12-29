const app_folder_setup = require('./app_folder_setup');
const log_event = require('./log_event');
const remote_disk = require('./remote_disk');
const remote_from_instance = require('./remote_from_instance');
const remote_reserve = require('./remote_reserve');
const service_ensure_running = require('./service_ensure_running');
const service_hold = require('./service_hold');
const service_phase = require('./service_phase');
const service_try_again = require('./service_try_again');
const service_version_folder = require('./service_version_folder');

// An app folder takes a new version of itself. Its files were sent beside it, to <folder>.new.
// The app is stopped first, whatever it was doing: every instance, no restart waiting, and
// every start asked meanwhile — a request, a restart timer, a person — waits for the replace,
// so bin/run never meets a folder whose bin/configure has not finished. Then <folder>.new
// becomes the folder, data/ is moved over from the old one, over any data/ the new files
// brought, the old one goes, bin/configure and bin/build run in it, and the new version is
// started, whatever the app was doing before.
//
// There is no way back to the old version once the folders are swapped. A new version that
// cannot be set up stays in place, its data/ in it, and the service says why it failed; it is
// not started until somebody asks, since bin/run in a folder that is not set up is a crash.
//
// A data/ the new files brought is never merged into the app's: a folder picked from a working
// copy brings that machine's own saves, keys and logs. It is set aside whole, and said:
//
//     {data_dropped}  true when the new files brought a data/ of their own and the app's own
//                     was kept in its place
async function service_replace(app, service)
{
    const folder = service_version_folder(service);
    if (folder === null) {
        throw status_error(400, `${service.name} is not an app folder: only a program run as bin/run in a folder of its own, or a docker service kept as a folder, takes a new version`);
    }
    // A start on the way is no reason to wait: it is stopped like the rest
    if (service.state.work !== null) {
        throw status_error(409, `${service.name} is busy ${service.state.work}: try again when it is done`);
    }
    const instance = service.state.instances[0];
    log_event(app, 'service_replace_begin', {service: service.name, folder, was: service_phase(service)});
    service.state.work = 'taking its new version';
    service.state.doing = service.state.work;
    service.state.said = [];
    let data_dropped = false;
    try {
        const remote = (instance.remote === null) ? remote_reserve(app, service, instance, []) : remote_from_instance(app, service, instance);
        await folder_check(app, remote, folder);
        await service_hold(app, service, 'a new version is put in its place', async function () {
            data_dropped = await folder_swap(app, remote, folder);
            await app_folder_setup(app, remote, service, folder).catch(function (error) {
                set_up_failed(service, error);
                throw error;
            });
            // A different program now: whatever it gave up on before is history, and the
            // starts that waited for the replace find it so
            service_try_again(app, service);
        });
        service.state.doing = 'starting its new version';
        await service_ensure_running(app, service);
    }
    catch (error) {
        log_event(app, 'service_replace_end_error', {service: service.name, reason: error.message, data_dropped});
        throw error;
    }
    finally {
        service.state.work = null;
        service.state.doing = null;
    }
    log_event(app, 'service_replace_end_ok', {service: service.name, data_dropped});
    return {data_dropped};
}

// Refused before anything is stopped: there is nothing to put in place, or a replace before
// this one did not finish
async function folder_check(app, remote, folder)
{
    const disk = remote_disk(app, remote);
    if (await exists(disk, `${folder}.new`) === false) {
        throw status_error(409, `no new version waits at ${folder}.new: its files go there first`);
    }
    if (await exists(disk, `${folder}.old`)) {
        throw status_error(409, `${folder}.old is left from a replacement that did not finish: look in it, and remove it once nothing in it is needed`);
    }
}

// The new files become the folder, and data/ comes over from the old one. A rename that fails
// before the new folder is in place puts the old one back, so the app is never without one.
// True when a data/ the new files brought went, for the app's own.
async function folder_swap(app, remote, folder)
{
    const disk = remote_disk(app, remote);
    const fresh = `${folder}.new`;
    const old = `${folder}.old`;
    await disk.rename(folder, old);
    try {
        await disk.rename(fresh, folder);
    }
    catch (error) {
        await disk.rename(old, folder);
        throw error;
    }
    const data = `${folder}/data`;
    let out = false;
    if (await exists(disk, `${old}/data`)) {
        if (await exists(disk, data)) {
            await disk.remove(data);
            out = true;
        }
        await disk.rename(`${old}/data`, data);
    }
    await disk.remove(old);
    return out;
}

// The new version is in place and not set up. It is not started by anything but a person
// asking: a request that waited for the replace is told why, instead of starting bin/run.
function set_up_failed(service, error)
{
    service.state.last_error = `${error.message} — the new version is in place, but not set up`;
    service.state.failures = 0;
    service.state.gave_up_at = Date.now();
}

async function exists(disk, asked)
{
    try {
        await disk.stat(asked);
        return true;
    }
    catch (error) {
        if (/ENOENT/.test(error.message)) {
            return false;
        }
        throw error;
    }
}

function status_error(status, message)
{
    const out = new Error(message);
    out.status = status;
    return out;
}

module.exports = service_replace;
