const agent_child_env = require('./agent_child_env');
const agent_fence_argv = require('./agent_fence_argv');
const agent_fence_check = require('./agent_fence_check');
const agent_fs_path = require('./agent_fs_path');
const agent_term_holder_py = require('./agent_term_holder_py');
const agent_term_keeper_start = require('./agent_term_keeper_start');
const agent_term_own = require('./agent_term_own');
const agent_term_read = require('./agent_term_read');
const agent_terms_dir = require('./agent_terms_dir');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const term_create_refusal = require('../../helpers/term_create_refusal');
const term_name_valid = require('../../helpers/term_name_valid');

// How long a new holder has to open its socket
const HOLDER_WAIT_MS = 5000;
const HOLDER_POLL_MS = 50;

// The terminal `name` kept on this machine, started when no holder runs it: answers once its
// socket is open. The holder is detached and writes to nothing this agent holds, so a restart
// of the agent leaves it running. Its shell has this agent's variables with `env` over them, and
// starts in `cwd`, under home when it is not absolute; a terminal running already keeps its own.
// python is started with -I: without it, it imports from the folder it starts in first, and a
// project's own json.py ran in place of the holder.
//
// With a fence its shell is started in it (agent_fence_py) and sees the fence's folders alone; `cwd`
// is under the first of them, or that one itself. No process out here has the variables or stands
// in a folder: whoever holds the token writes both, and either could make python run its code.
//
//     fence = {token, folders, internet, ai_box}   whose it is, a token's id, what it sees, and
//                                                  whether ai-box works from there
async function agent_term_start(name, cols, rows, env, cwd, fence)
{
    if (term_name_valid(name) === false) {
        throw new Error(`not a terminal name: ${JSON.stringify(name)}`);
    }
    const refused = term_create_refusal(env, cwd);
    if (refused !== null) {
        throw new Error(refused);
    }
    const running = agent_term_read(name);
    if (running !== null) {
        agent_term_own(running, fence);
        if (fence && (is_same_fence(running.fence, fence) === false)) {
            throw new Error(`the terminal ${name} was opened when its token had other folders: end it, and open it again`);
        }
        return {name, created: false};
    }
    const asked = (typeof cwd === 'string') ? cwd : '.';

    let argv = [process.env.SHELL || '/bin/bash', '-l'];
    let dir = path.resolve(os.homedir(), asked);
    let given = env;
    if (fence) {
        const start = asked.startsWith('~') ? agent_fs_path(asked) : path.resolve(agent_fs_path(fence.folders[0]), asked);
        const checked = await agent_fence_check(fence, '--start', start);
        if (checked.said !== null) {
            throw new Error((checked.command === null) ? checked.said : `${checked.said}: ${checked.command}`);
        }
        argv = agent_fence_argv(fence, '--start', start);
        dir = os.homedir();
        given = {SERVICEMAN_FENCE_ENV: JSON.stringify(env || {})};
    }
    else if ((fs.existsSync(dir) === false) || (fs.statSync(dir).isDirectory() === false)) {
        throw new Error(`no folder ${dir} on this machine`);
    }
    const base = path.join(agent_terms_dir(), name);
    fs.mkdirSync(path.dirname(base), {recursive: true, mode: 0o700});
    fs.writeFileSync(`${base}.size`, `${cols} ${rows}\n`);
    // The keeper of the machine's screens, up first so the holder sends it every byte from the
    // first; none, and the holder goes on without it
    const keeper = await agent_term_keeper_start();
    const child = child_process.spawn('python3', ['-I', '-c', agent_term_holder_py, base, String(cols), String(rows), ...argv], {
        cwd: dir,
        env: Object.assign(agent_child_env({TERM: 'xterm-256color'}, given), {
            SERVICEMAN_TERM_KEEPER: (keeper === null) ? '' : keeper,
            SERVICEMAN_TERM_FENCE: JSON.stringify(fence || null),
        }),
        detached: true,
        stdio: 'ignore',
    });
    // A spawn that fails says so as an event, and unheard it would take the agent down with it
    let failed = null;
    child.on('error', e => failed = e);
    child.unref();
    const time0 = Date.now();
    while (agent_term_read(name) === null) {
        if (failed !== null) {
            throw new Error(`the terminal ${name} did not start: ${failed.message}`);
        }
        if (Date.now() - time0 > HOLDER_WAIT_MS) {
            throw new Error(`the terminal ${name} did not start: is python3 on this machine?`);
        }
        await new Promise(v => setTimeout(v, HOLDER_POLL_MS));
    }
    return {name, created: true};
}

function is_same_fence(a, b)
{
    return JSON.stringify([a.folders, a.internet, Boolean(a.ai_box)]) === JSON.stringify([b.folders, b.internet, Boolean(b.ai_box)]);
}

module.exports = agent_term_start;
