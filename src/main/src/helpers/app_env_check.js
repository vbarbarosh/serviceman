const remote_can = require('./remote_can');
const service_env_kept = require('./service_env_kept');
const service_env_names = require('./service_env_names');

// All an app keeps together, written as JSON: they are read at each of its starts, and a token may
// send any number of calls
const BYTES_MAX = 8192;

// Throws why the variables of a call (app_env_read) cannot be given to an app on that machine
function app_env_check(app, remote, service, changes)
{
    if (Object.keys(changes).length === 0) {
        return;
    }
    const picked = service_env_names.picked(service).find(v => Object.hasOwn(changes, v));
    if (picked !== undefined) {
        throw failure(400, `${picked} is filled by a database or a folder of ${service.name}, on its Data tab`);
    }
    const env = service_env_kept.merge(app, service, changes);
    if (Buffer.byteLength(JSON.stringify(env)) > BYTES_MAX) {
        throw failure(413, `the variables of ${service.name} are above ${BYTES_MAX} bytes: that is the most an app keeps`);
    }
    const has_values = Object.values(env).some(v => (v !== null));
    if ((service.image !== null) && has_values && (remote.state.phase === 'online') && (remote_can(remote, 'program_env_file') === false)) {
        throw failure(409, `${remote.name} has an agent from before the variables kept for an app: its page says how it updates`);
    }
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status, step: 'check', said: []});
}

app_env_check.BYTES_MAX = BYTES_MAX;

module.exports = app_env_check;
