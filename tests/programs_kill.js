const fs = require('fs');
const path = require('path');

// The programs an agent wrote down in its folder are killed, each with its whole process group.
// A program outlives the agent that started it, as on a machine, and one a door woke with
// serviceman away is stopped by nobody else: a test leaves none behind.
function programs_kill(agent_dir)
{
    const dir = path.join(agent_dir, 'programs');
    for (const name of (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(v => v.endsWith('.json'))) {
        try {
            process.kill(-JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).pid, 'SIGKILL');
        }
        catch {
            // Gone already
        }
    }
}

module.exports = programs_kill;
