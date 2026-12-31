const fs = require('fs');

// The pid of the shell of a terminal: the holder's own child, or in a fence the third process of
// the world made for it (agent_fence_py), whose own number in there is 3. Null while the fence is
// not up yet.
function agent_term_shell_pid(found)
{
    if (!found.fence) {
        return found.shell_pid;
    }

    // A process has a number in every world it is in, this one first: with the internet there is
    // one more around the fence, pasta's
    const worlds = found.fence.internet ? 3 : 2;
    for (const pid of fs.readdirSync('/proc').filter(v => /^\d+$/.test(v))) {
        const numbers = numbers_read(pid);
        if ((numbers.length === worlds) && (numbers.at(-1) === '3') && (session_read(pid) === found.shell_pid)) {
            return Number(pid);
        }
    }
    return null;
}

function numbers_read(pid)
{
    const line = /^NSpid:\s*(.*)$/m.exec(file_read(`/proc/${pid}/status`));
    return (line === null) ? [] : line[1].split(/\s+/);
}

// The fourth field after the name in parentheses, counted from the state
function session_read(pid)
{
    const text = file_read(`/proc/${pid}/stat`);
    return Number(text.slice(text.lastIndexOf(')') + 2).split(' ')[3]);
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

module.exports = agent_term_shell_pid;
