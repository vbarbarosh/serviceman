const agent_term_end = require('../src/agent/src/agent_term_end');
const agent_term_end_idle = require('../src/agent/src/agent_term_end_idle');
const agent_term_read = require('../src/agent/src/agent_term_read');
const agent_term_running = require('../src/agent/src/agent_term_running');
const agent_term_start = require('../src/agent/src/agent_term_start');
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const test = require('node:test');

async function until(check, what)
{
    for (const begin = Date.now(); check() === false; await new Promise(v => setTimeout(v, 20))) {
        assert.ok(Date.now() - begin < 10000, `waited too long for ${what}`);
    }
}

// What stands in front in a terminal, as the kernel keeps it for the shell: true while that is the
// shell itself, at its prompt
function prompt_stands(name)
{
    const pid = agent_term_read(name).shell_pid;
    const text = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return (text.slice(text.lastIndexOf(')') + 2).split(' ')[5] === String(pid));
}

// Whether these, and nothing more, run in a terminal. A program that is typed is a copy of the shell at
// first, and becomes itself a moment later
function programs_run(name, lines)
{
    return agent_term_running(name).join() === lines.join();
}

function process_runs(pid)
{
    try {
        const text = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
        return (text.slice(text.lastIndexOf(')') + 2).startsWith('Z') === false);
    }
    catch {
        return false;
    }
}

// A terminal of this computer, in a folder of its own: what is typed in it, and what it printed.
// Its holder is gone before the folder is
async function terminal_open(t, name)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-term-'));
    const before = {SERVICEMAN_AGENT_DIR: process.env.SERVICEMAN_AGENT_DIR, SHELL: process.env.SHELL};
    Object.assign(process.env, {SERVICEMAN_AGENT_DIR: dir, SHELL: '/bin/bash'});
    await agent_term_start(name, 80, 24, {}, dir);
    const base = agent_term_read(name).base;
    const socket = net.connect(`${base}.sock`);
    t.after(async function () {
        await agent_term_end({name});
        await until(() => (fs.existsSync(`${base}.json`) === false), 'the holder\'s end');
        socket.destroy();
        for (const key of Object.keys(before)) {
            if (before[key] === undefined) {
                delete process.env[key];
            }
            else {
                process.env[key] = before[key];
            }
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    const out = {
        heard: '',
        type: function (text) {
            socket.write(text);
        },
    };
    socket.on('data', function (chunk) {
        out.heard += chunk.toString('utf8');
    });
    return out;
}

// One slip of the hand on a tab's × ended a count that had run for an hour
test('a terminal with a program in front is left as it is, and the program is named as it was typed', async function (t) {
    const terminal = await terminal_open(t, 'work');
    terminal.type('echo $((40 + 2)) up; sleep 600 | cat\n');
    await until(() => terminal.heard.includes('42 up') && programs_run('work', ['sleep 600']), 'the program in front');
    assert.deepStrictEqual(await agent_term_end_idle({name: 'work'}), {ended: false, running: ['sleep 600']});
    assert.notStrictEqual(agent_term_read('work'), null, 'it runs on');

    // Ctrl-C, and the shell is back at its prompt
    terminal.type('\x03');
    await until(() => prompt_stands('work'), 'the prompt');
    assert.deepStrictEqual(await agent_term_end_idle({name: 'work'}), {ended: true});
    await until(() => (agent_term_read('work') === null), 'the end of the terminal');
});

// The shell passes the hang-up on to its jobs: what was left with & ends too, and nohup is how
// one is told to run on. A helper of the prompt has the terminal for none of its three streams
test('jobs left in the background are named after the program in front, when they would end with it', async function (t) {
    const terminal = await terminal_open(t, 'work');
    terminal.type('sleep 601 & echo "job $! one"\n');
    terminal.type('while true; do sleep 602; done & echo "job $! two"\n');
    terminal.type('nohup sleep 603 & echo "job $! three"\n');
    terminal.type('sleep 604 <&- >/dev/null 2>&1 & echo "job $! four"\n');
    await until(() => /job \d+ four/.test(terminal.heard) && prompt_stands('work'), 'the jobs');
    const pids = ['one', 'two', 'three', 'four'].map(v => Number(new RegExp(`job (\\d+) ${v}`).exec(terminal.heard)[1]));
    t.after(function () {
        for (const pid of pids.filter(process_runs)) {
            process.kill(pid, 'SIGKILL');
        }
    });
    await until(() => programs_run('work', ['sleep 601', 'sleep 602']), 'the loop\'s first sleep');
    assert.deepStrictEqual(await agent_term_end_idle({name: 'work'}), {ended: false, running: ['sleep 601', 'sleep 602']});

    terminal.type('sleep 605\n');
    await until(() => programs_run('work', ['sleep 605', 'sleep 601', 'sleep 602']), 'the program in front');
    assert.deepStrictEqual(await agent_term_end_idle({name: 'work'}), {ended: false, running: ['sleep 605', 'sleep 601', 'sleep 602']});

    await agent_term_end({name: 'work'});
    await until(() => (process_runs(pids[0]) === false) && (process_runs(pids[1]) === false), 'the end of the two that were named');
    assert.strictEqual(process_runs(pids[2]), true, 'nohup runs on');
});

test('a terminal that is not running is ended already, and a name that is none is refused', async function (t) {
    await terminal_open(t, 'work');
    assert.deepStrictEqual(await agent_term_end_idle({name: 'other'}), {ended: false});
    await assert.rejects(agent_term_end_idle({name: '../work'}), {message: 'not a terminal name: "../work"'});
});
