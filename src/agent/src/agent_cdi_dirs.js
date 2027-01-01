const agent_shell = require('./agent_shell');

// podman's by itself
const PODMAN_DIRS = ['/etc/cdi', '/var/run/cdi'];

// The folders this machine's engine reads CDI files in, each a file that says what a container is given
// with a device: NVIDIA's card with the libraries of its driver (nvidia_lacks). The last one wins. []
// for a docker that has it off, null for an engine that knows of no such files.
//
// docker says it itself, from 25 on. podman does not, so it goes by its version: from 4.1 on it reads
// two folders, but for 5.1 to 5.5, which read the first alone.
async function agent_cdi_dirs(engine, timeout)
{
    if (engine.name === 'podman') {
        const [major, minor] = engine.version.split('.').map(Number);
        if ((major < 4) || ((major === 4) && (minor < 1))) {
            return null;
        }
        return ((major === 5) && (minor >= 1) && (minor <= 5)) ? PODMAN_DIRS.slice(0, 1) : PODMAN_DIRS;
    }
    const said = await agent_shell([engine.command, 'info', '--format', '{{json .CDISpecDirs}}'], {timeout});
    try {
        return said.ok ? (JSON.parse(said.stdout) || []) : null;
    }
    catch {
        return null;
    }
}

module.exports = agent_cdi_dirs;
