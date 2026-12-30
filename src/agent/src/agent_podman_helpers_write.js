const agent_dir = require('./agent_dir');
const agent_say = require('./agent_say');
const file_write_synced = require('./file_write_synced');
const fs = require('fs');
const log_uid = require('../../helpers/log_uid');
const path = require('path');

const FILE_MODE = 0o755;
// The program that carries a container's network, slirp4netns with podman 4 and pasta with podman 5,
// and how many files it may open. One is a UDP port of the machine, held for a conversation of the
// container until that was silent for a while, or a TCP connection. slirp4netns gives a port back 10 s
// after an answered name lookup and 4 minutes after anything else, pasta 3 minutes after either; and
// pasta carries the visitors of a published port too, 6 files each. So it may open more, and still
// leaves the machine 11,000 of its 28,232 ports.
const OPEN_FILES = {slirp4netns: 4096, pasta: 16384};

// Writes the folder podman finds those programs in first, and answers with it: a script for each, which
// takes the limit and becomes the machine's own one, further on the PATH. Without it one container can
// take every UDP port of the machine, and then nothing there looks up a name. env_from_engine puts the
// folder on the PATH of the agent's podman commands; by hand it is the same:
//
//     PATH="$HOME/serviceman-agent/bin.podman:$PATH" podman run …
//
// Where it cannot be written podman finds the machine's own ones, and that is said.
function agent_podman_helpers_write()
{
    const out = path.join(agent_dir(), 'bin.podman');
    try {
        for (const name of Object.keys(OPEN_FILES)) {
            const file = path.join(out, name);
            const text = render_helper(name);
            if ((fs.existsSync(file) === false) || (fs.readFileSync(file, 'utf8') !== text)) {
                file_write_synced(file, text, FILE_MODE);
            }
        }
    }
    catch (error) {
        agent_say(log_uid(), 'agent_podman_helpers_error', {reason: error.message, then: 'a container may take every UDP port of this machine'});
    }
    return out;
}

function render_helper(name)
{
    return `#!/bin/sh
# Written by the serviceman agent, which puts this folder first in the PATH of its podman commands:
# podman runs this in place of ${name}, the program that carries a container's network. Each
# conversation of the container, a name lookup too, holds a UDP port of this machine there for
# minutes, an open file each. With no limit one container can take them all, and then nothing on
# this machine looks up a name. A machine whose own limit is lower keeps it.
ulimit -n ${OPEN_FILES[name]} 2>/dev/null
PATH=\${PATH#*:}
exec ${name} "$@"
`;
}

module.exports = agent_podman_helpers_write;
