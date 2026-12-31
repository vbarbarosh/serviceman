const agent_child_env = require('./agent_child_env');
const agent_fence_argv = require('./agent_fence_argv');
const agent_shell = require('./agent_shell');
const os = require('os');

// Longer than a fence takes to be made and taken down; a folder on a disk that does not answer
// would hold it for ever
const CHECK_TIMEOUT_MS = 10000;

// Whether this machine can make the fence: {said: null}, or why not in words, and the command that
// mends it when there is one
async function agent_fence_check(fence, ...asked)
{
    const argv = agent_fence_argv(fence, '--check', ...asked);
    const answer = await agent_shell(argv, {cwd: os.homedir(), env: agent_child_env(), timeout: CHECK_TIMEOUT_MS});
    if (answer.ok) {
        return {said: null, command: null};
    }
    if (/^spawn python3 ENOENT/.test(answer.stderr)) {
        return {said: 'python3, which runs the fence, is not on this machine', command: 'sudo apt-get update && sudo apt-get install -y python3'};
    }
    if (answer.killed) {
        return {said: `the fence was not made within ${CHECK_TIMEOUT_MS/1000} seconds: is a disk of its folders away?`, command: null};
    }
    const lines = answer.stderr.trim().split('\n');

    // Its own words and command, or python's of a fault nobody thought of, which end with what it is
    if (lines[0].startsWith('Traceback')) {
        return {said: `the fence failed: ${lines.at(-1)}`, command: null};
    }
    return {said: lines[0], command: (lines.length === 1) ? null : lines[1]};
}

module.exports = agent_fence_check;
