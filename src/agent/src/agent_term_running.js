const agent_term_read = require('./agent_term_read');
const agent_term_shell_pid = require('./agent_term_shell_pid');
const argv_line = require('../../helpers/argv_line');
const fs = require('fs');

// What runs in the terminal `name` beside its shell and would end with it, each as it was typed:
// the program in front first, then the jobs left in the background. None while the shell stands
// at its prompt with nothing behind it, and for a terminal that is not running.
//
// The end is a hang-up, and the shell passes it on to its jobs. One that does not listen to it
// (nohup) runs on and is not counted, nor is a helper the prompt keeps behind the shell, which
// has the terminal for none of its three streams. What makes a fence, in the group of the
// holder's child, is no program of the terminal's either.
function agent_term_running(name)
{
    const found = agent_term_read(name);
    const shell_pid = (found === null) ? null : agent_term_shell_pid(found);
    const shell = (shell_pid === null) ? null : stat_read(shell_pid);
    if (shell === null) {
        return [];
    }
    const own = line_read(shell_pid);
    const lines = new Map([[shell.front, '']]);
    const pids = fs.readdirSync('/proc').filter(v => /^\d+$/.test(v)).map(Number).sort((a, b) => a - b);
    for (const pid of pids) {
        const stat = stat_read(pid);
        if ((stat === null) || (stat.session !== found.shell_pid) || [shell.group, found.shell_pid].includes(stat.group)) {
            continue;
        }
        if (hang_up_ignored(pid) || ((stat.group !== shell.front) && (terminal_held(pid) === false))) {
            continue;
        }

        // The first of a pipeline names it. A loop is the shell once more, and what it runs names it
        const line = lines.get(stat.group) || '';
        if ((line === '') || (line === own)) {
            lines.set(stat.group, line_read(pid) || line);
        }
    }
    return Array.from(lines.values()).filter(v => v !== '');
}

// The process group and the session a process is in, and the group in front in its terminal, as
// the kernel keeps them in /proc/<pid>/stat: its fifth, sixth and eighth field, counted after the
// name in parentheses; null for a process that is gone
function stat_read(pid)
{
    const text = file_read(`/proc/${pid}/stat`);
    const fields = text.slice(text.lastIndexOf(')') + 2).split(' ').map(Number);
    return (text === '') ? null : {group: fields[2], session: fields[3], front: fields[5]};
}

// SIGHUP is the first signal, and the lowest bit of what the process ignores
function hang_up_ignored(pid)
{
    const mask = /^SigIgn:\s*([0-9a-f]+)$/m.exec(file_read(`/proc/${pid}/status`));
    return (mask !== null) && (parseInt(mask[1].slice(-1), 16) % 2 === 1);
}

// Whether a process reads from a terminal or prints to one; so it is taken to be when it is
// another user's, whose files are not ours to look at
function terminal_held(pid)
{
    try {
        return [0, 1, 2].some(v => terminal_at(`/proc/${pid}/fd/${v}`));
    }
    catch {
        return true;
    }
}

function terminal_at(file)
{
    try {
        return fs.readlinkSync(file).startsWith('/dev/pts/');
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return false;
        }
        throw error;
    }
}

// The words a process was started with, as one line, '' for one that has ended. A program that
// writes a title over them leaves one word with spaces, and room after it
function line_read(pid)
{
    const words = file_read(`/proc/${pid}/cmdline`).replace(/[\0 ]+$/, '').split('\0');
    return (words.length === 1) ? words[0] : argv_line(words);
}

// A file of /proc, '' when its process is gone
function file_read(file)
{
    try {
        return fs.readFileSync(file, 'utf8');
    }
    catch {
        return '';
    }
}

module.exports = agent_term_running;
