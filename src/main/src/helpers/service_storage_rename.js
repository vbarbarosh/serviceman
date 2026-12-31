const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const is_service_up = require('./is_service_up');
const log_event = require('./log_event');
const path = require('path');
const remote_call = require('./remote_call');
const remote_candidates = require('./remote_candidates');
const service_ensure_running = require('./service_ensure_running');
const service_stop = require('./service_stop');
const volume_keep_root = require('./volume_keep_root');

// What a service stores under no name of its own (":/app/data", a folder left to serviceman on
// its Data tab) is in data/<its name> in the agent's folder, on the machine it runs on. A new
// name takes that folder along. Without this it stayed under the old name, and the service came
// up under the new one with an empty folder, as if all it had stored was gone.
//
// One that runs on a machine that is away keeps its name until the machine is back: it could not
// be stopped there, and would be started a second time, beside itself, under the new one.
//
// Runs before the new name is written anywhere: a refusal throws, with its status, and the
// service is as it was. It is stopped first, so what it writes as it stops goes along too.
//
//     name  its new name
//
// Gives whether it was up until then, for the new name to go on from there.
async function service_storage_rename(app, service, name)
{
    if (is_storing(service) === false) {
        const lost = service.state.instances.find(v => v.phase === 'lost');
        if (lost !== undefined) {
            throw failure(409, `${lost.remote} is not connected, and ${service.name} runs there: rename it once ${lost.remote} is back`);
        }
        return false;
    }
    const moves = [];
    for (const remote of remote_candidates(app, service)) {
        const move = await move_of(app, remote, service.name, name);
        if (move !== null) {
            moves.push(move);
        }
    }
    if (moves.length === 0) {
        return false;
    }
    const was_up = is_service_up(service);
    await service_stop(app, service, `the service is being renamed to ${name}`);
    for (const {remote, from, to} of moves) {
        try {
            await remote_call(app, remote, 'fs_rename', {from, to});
        }
        catch (error) {
            if (was_up) {
                // instance_start says why, should it fail
                service_ensure_running(app, service).catch(ignore);
            }
            throw failure(500, `what ${service.name} stores on ${remote.name}, ${from}, could not take the new name: ${error.message}`);
        }
        log_event(app, 'service_storage_renamed', {service: service.name, name, remote: remote.name, from, to});
    }
    return was_up;
}

function is_storing(service)
{
    const volumes = (service.volumes === undefined) ? [] : service.volumes;
    const folders = (service.folders === undefined) ? [] : service.folders;
    return volumes.some(v => v.kind === 'kept') || folders.some(v => v.path === null);
}

// What there is to move on one machine, {remote, from, to}, or null for nothing. An agent that
// does not say where it keeps things started nothing that stores.
async function move_of(app, remote, before, after)
{
    if (remote.state.phase !== 'online') {
        throw failure(409, `${remote.name} is not connected, and what ${before} stores is there: rename it once ${remote.name} is back`);
    }
    const root = volume_keep_root(app, remote);
    if (root === null) {
        return null;
    }
    const from = path.posix.join(root, 'data', before);
    const to = path.posix.join(root, 'data', after);
    if ((await is_there(app, remote, from)) === false) {
        return null;
    }
    if (await is_there(app, remote, to)) {
        throw failure(409, `data/${after} is there already on ${remote.name}, left by an app of that name before: take it away there, or pick another name`);
    }
    return {remote, from, to};
}

async function is_there(app, remote, file)
{
    try {
        await remote_call(app, remote, 'fs_stat', {path: file});
        return true;
    }
    catch (error) {
        if (/ENOENT/.test(error.message) === false) {
            throw error;
        }
        return false;
    }
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status});
}

module.exports = service_storage_rename;
