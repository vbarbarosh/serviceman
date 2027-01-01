const fence_before = require('./fence_before');
const remote_call = require('./remote_call');

// The agent gives up on a disk that does not answer sooner than this
const CHECK_TIMEOUT_MS = 15000;

// Whether a machine can make a fence of these folders, said to whoever gives a token one:
// {said: null}, or why not in words, with the command that mends it when there is one
async function fence_check(app, name, fence)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        return {said: `No machine named ${JSON.stringify(name)}`, command: null};
    }
    if (remote.state.phase !== 'online') {
        return {said: 'Machine offline, sandbox support unknown', command: null};
    }
    const before = fence_before(remote, fence);
    if (before !== null) {
        return {said: 'Agent is outdated', command: null};
    }
    try {
        return await remote_call(app, remote, 'fence_check', fence, CHECK_TIMEOUT_MS);
    }
    catch (error) {
        return {said: error.message, command: null};
    }
}

module.exports = fence_check;
