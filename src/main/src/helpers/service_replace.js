const app_folder_setup = require('./app_folder_setup');
const docker_folder_shell = require('./docker_folder_shell');
const last_line = require('../../../helpers/last_line');
const log_event = require('./log_event');
const remote_disk = require('./remote_disk');
const remote_from_instance = require('./remote_from_instance');
const remote_reserve = require('./remote_reserve');
const service_commits = require('./service_commits');
const service_compose_folder = require('./service_compose_folder');
const service_ensure_running = require('./service_ensure_running');
const service_env_kept = require('./service_env_kept');
const service_gpu_give = require('./service_gpu_give');
const service_hold = require('./service_hold');
const service_now = require('./service_now');
const service_phase = require('./service_phase');
const service_start_said = require('./service_start_said');
const service_try_again = require('./service_try_again');
const service_version_folder = require('./service_version_folder');

// How many of the last lines a start that failed printed go with the error
const SAID_LINES = 40;

// An app folder takes a new version of itself. Its files were sent beside it, to <folder>.new.
// The app is stopped first, whatever it was doing: every instance, no restart waiting, and
// every start asked meanwhile — a request, a restart timer, a person — waits for the replace,
// so bin/run never meets a folder whose bin/configure has not finished. Then the folder is set
// aside as <folder>.old, <folder>.new becomes the folder, data/ is moved over from the old one,
// over any data/ the new files brought, bin/configure and bin/build run in it, and the new
// version is started, whatever the app was doing before. Once it is started, which with a port
// means that it answers, the old one goes.
//
// A new version that cannot be set up or does not start gives way to the old one: it is stopped,
// data/ goes back, its files go back to <folder>.new, the old folder is the folder again, and the
// old version is started, whatever the app was doing before. It is not set up again: what its
// bin/configure made is in its folder. data/ is one folder, so what the new version changed in it
// before it failed stays changed. The error says both, why the new version failed and what became
// of the old one:
//
//     error.kept   'old' when the version before is in its folder and started, null when that
//                  failed too
//     error.step   what failed: 'configure', 'build' or 'start', or 'send' for files that could not
//                  be put in the folder's place
//     error.said   the last lines of what that step or the program printed, 40 at most
//
// What is refused before the app is stopped has none of the three. When the old version cannot be
// put back, the new one is not started until somebody asks, and the service says why.
//
// serviceman may be stopped between the swap and the answer, and <folder>.old is then there for the
// next version to find (folder_check).
//
// A data/ the new files brought is never merged into the app's: a folder picked from a working
// copy brings that machine's own saves, keys and logs. It is set aside whole, and said:
//
//     {data_dropped}  true when the new files brought a data/ of their own and the app's own
//                     was kept in its place
//
// `env` is what the new version changes of its variables (service_env_kept.change), undefined for
// nothing. They are there before bin/configure runs, and go back with the version before. `commit` is
// the one its files are of (commit_from_zip), kept once it runs; undefined or null when not known.
// `wants_gpu` says that it asks for the video card: an app that has none is given one before the new
// version starts (service_gpu_give), and the version before is without it again.
async function service_replace(app, service, env, commit, wants_gpu)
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

    // For the way back: renames, what changed places so far, [from, to] each, env_before, the
    // variables kept before the new version's, and gpu_given, whether it was given the video card
    const swap = {remote: null, folder, fresh: `${folder}.new`, old: `${folder}.old`, renames: [], env_before: undefined, gpu_given: false, data_dropped: false};
    log_event(app, 'service_replace_begin', {service: service.name, folder, was: service_phase(service)});
    service.state.work = 'taking its new version';
    service.state.doing = service.state.work;
    service.state.said = [];
    try {
        swap.remote = (instance.remote === null) ? remote_reserve(app, service, instance, []) : remote_from_instance(app, service, instance);
        await folder_check(app, swap);
        const failed = await new_version_start(app, service, swap, env, wants_gpu);
        if (failed !== null) {
            throw await old_version_start(app, service, swap, failed);
        }
        service_commits.put(app, service.name, (commit === undefined) ? null : commit);
        service.state.doing = null;
        await old_version_remove(app, service, swap);
    }
    catch (error) {
        log_event(app, 'service_replace_end_error', {service: service.name, reason: error.message, data_dropped: swap.data_dropped});
        throw error;
    }
    finally {
        service.state.work = null;
        service.state.doing = null;
    }
    log_event(app, 'service_replace_end_ok', {service: service.name, data_dropped: swap.data_dropped});
    return {data_dropped: swap.data_dropped};
}

// Refused before anything is stopped: there is nothing to put in place, or a replace before
// this one did not finish. A <folder>.old that is there is told by what it holds: data/ leaves it
// for the version put in its place before anything else happens to that one, so one with a data/,
// or with no folder in its place, is a swap that was cut short, and may be all there is of the app.
// Any other is the version kept before, and goes.
async function folder_check(app, {remote, folder, fresh, old})
{
    const disk = remote_disk(app, remote);
    if (await exists(disk, fresh) === false) {
        throw status_error(409, `no new version waits at ${fresh}: its files go there first`);
    }
    if (await exists(disk, old) === false) {
        return;
    }
    if (await data_exists(disk, old) || (await exists(disk, folder) === false)) {
        throw status_error(409, `${old} is left from a replacement that did not finish: look in it, and remove it once nothing in it is needed`);
    }
    try {
        await disk.remove(old);
    }
    catch (error) {
        throw status_error(409, `${old}, the version kept before, cannot be removed: ${error.message}. Remove it on ${remote.name}, then send the new version again`);
    }
}

// The new version put in the folder's place, set up and started: null once it is started, or what
// failed, the version before in its folder again.
//
//     {message, step, said, back_error}
//     back_error   why the version before could not be put back, null when it is there
async function new_version_start(app, service, swap, env, wants_gpu)
{
    let failed = null;

    await service_hold(app, service, 'a new version is put in its place', async function () {
        try {
            await folder_swap(app, swap);
            if (env !== undefined) {
                swap.env_before = service_env_kept.change(app, service, env);
            }
            await app_folder_setup(app, swap.remote, service, swap.folder);
            if (wants_gpu) {
                swap.gpu_given = await service_gpu_give(app, service.name);
            }

            // A different program now: whatever it gave up on before is history, and the
            // starts that waited for the replace find it so
            service_try_again(app, service);
        }
        catch (error) {
            // Before the starts that wait are let go: none of them meets a version not set up
            failed = {message: error.message, step: (error.step === undefined) ? 'send' : error.step, said: (error.said === undefined) ? [] : error.said, back_error: null};
            await old_version_back(app, service, swap, failed);
        }
    });
    if (failed !== null) {
        return failed;
    }
    service.state.doing = 'starting its new version';
    try {
        await service_ensure_running(app, service);
        return null;
    }
    catch (error) {
        failed = {message: error.message, step: 'start', said: await service_start_said(app, service, SAID_LINES), back_error: null};
    }

    // A save may have given it another definition while it was starting: that one is what runs now
    const now = service_now(app, service);
    try {
        await service_hold(app, now, 'its new version did not start', () => old_version_back(app, now, swap, failed));
    }
    catch (error) {
        // It would not stop, and a folder is not taken from under what runs in it
        new_version_left(app, now, swap, failed, error);
    }
    return failed;
}

// The version before in its folder again, while nothing can start in it
async function old_version_back(app, service, swap, failed)
{
    log_event(app, 'service_replace_back', {service: service.name, step: failed.step, reason: last_line(failed.message)});
    service.state.doing = 'going back to the version before';
    try {
        await folder_swap_undo(app, swap);
        if (swap.env_before !== undefined) {
            service_env_kept.write(app, service.name, swap.env_before);
        }
        if (swap.gpu_given) {
            await service_gpu_give.undo(app, service.name);
        }
        if ((failed.step === 'start') && (service_compose_folder(service) !== null)) {
            await compose_leftovers_remove(app, service, swap.remote);
        }

        // What the new version failed at is not the old one's
        service_try_again(app, service);
    }
    catch (error) {
        new_version_left(app, service, swap, failed, error);
    }
}

// The version before could not be put back. What is in the folder is the new one, which failed, or a
// part of it: only a person asking starts that, and a request is told why
function new_version_left(app, service, swap, failed, error)
{
    log_event(app, 'service_replace_back_error', {service: service.name, reason: error.message});
    failed.back_error = error.message;
    service.state.last_error = failure_said(service, swap, failed, null);
    service.state.failures = 0;
    service.state.gave_up_at = Date.now();
}

// The version before started again, where it could be put back: the error for whoever sent the new
// one, once it is known what became of both
async function old_version_start(app, service, swap, failed)
{
    let start_error = null;

    if (failed.back_error === null) {
        service.state.doing = 'starting the version before';
        try {
            if (app.service_by_name[service.name] === undefined) {
                throw new Error('it is not in the config any more');
            }
            await service_ensure_running(app, service);
        }
        catch (error) {
            start_error = error.message;
        }
    }
    const kept = ((failed.back_error === null) && (start_error === null)) ? 'old' : null;
    return Object.assign(new Error(failure_said(service, swap, failed, start_error)), {kept, step: failed.step, said: failed.said});
}

// Both in one line, what became of the version before first: why the new one failed may be all
// that its bin/configure printed
function failure_said(service, swap, failed, start_error)
{
    const what = `the new version of ${service.name} ${(failed.step === 'send') ? 'could not be put in its place' : 'failed'}`;
    const why = reason_said(service, failed.message);
    if (failed.back_error !== null) {
        return `${what}, and the version before could not be put back from ${swap.old} (${reason_said(service, failed.back_error)}): ${why}`;
    }
    if (start_error !== null) {
        return `${what}, and the version before is back in its folder but did not start (${reason_said(service, start_error)}): ${why}`;
    }
    return `${what}, and the version before is back and runs: ${why}`;
}

// A reason without the service's name before it, which the line has already
function reason_said(service, text)
{
    return text.startsWith(`${service.name}: `) ? text.slice(service.name.length + 2) : text;
}

// The new version runs, and the one before is not needed any more. One that cannot be removed (a
// file of another user in it) is no fault of the new version: it stays, for the next one to meet.
async function old_version_remove(app, service, {remote, old})
{
    try {
        await remote_disk(app, remote).remove(old);
    }
    catch (error) {
        log_event(app, 'service_replace_old_error', {service: service.name, folder: old, reason: error.message});
    }
}

// The new files become the folder, and data/ comes over from the old one. A data/ the new files
// brought goes before anything moves: from then on a data/ in the old folder says that the swap was
// cut short. A rename is written down before it is asked for: one whose answer is lost may be made.
async function folder_swap(app, swap)
{
    const {remote, folder, fresh, old} = swap;
    const disk = remote_disk(app, remote);
    const has_data = await data_exists(disk, folder);
    if (has_data && await data_exists(disk, fresh)) {
        await disk.remove(`${fresh}/data`);
        swap.data_dropped = true;
    }
    const renames = [[folder, old], [fresh, folder]].concat(has_data ? [[`${old}/data`, `${folder}/data`]] : []);
    for (const [from, to] of renames) {
        swap.renames.push([from, to]);
        await disk.rename(from, to);
    }
}

// Every rename that was made, undone, the last one first. Files sent to <folder>.new meanwhile are a
// newer version waiting there: the one that failed goes, as it would for them.
async function folder_swap_undo(app, {remote, folder, fresh, renames})
{
    const disk = remote_disk(app, remote);
    for (const [from, to] of renames.slice().reverse()) {
        const is_made = (to === `${folder}/data`) ? await data_exists(disk, folder) : await exists(disk, to);
        if (is_made === false) {
            continue;
        }
        if ((from === fresh) && await exists(disk, fresh)) {
            await disk.remove(folder);
            continue;
        }
        await disk.rename(to, from);
    }
}

// What only the new files ran is stopped with the rest, and would stay there for good. The line a
// person would type in the folder, `docker compose up --no-start --remove-orphans`, takes it away
// and makes the old version's containers again where the new files changed them. Not `down`: a
// volume docker itself gave a container goes on to the one made in its place, and down would part
// them. One that fails is a line in the log: the start after it meets the same fault, and says it.
async function compose_leftovers_remove(app, service, remote)
{
    try {
        const answer = await docker_folder_shell(app, remote, service, ['up', '--no-start', '--remove-orphans'], service.name);
        if (answer.ok === false) {
            throw new Error(`docker compose up --no-start --remove-orphans in ${service.cwd} failed: ${answer.stderr.trim()}`);
        }
    }
    catch (error) {
        log_event(app, 'service_replace_leftovers_error', {service: service.name, reason: error.message});
    }
}

// Whether the folder holds a data/. A link to another disk leads nowhere while that disk is away,
// and is the app's data/ all the same: the list of the folder has its name, a stat would follow it.
async function data_exists(disk, folder)
{
    const {items} = await disk.list(folder);
    return items.some(v => v.name === 'data');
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
