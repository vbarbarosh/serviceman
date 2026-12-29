const fs = require('fs');

// The stand-in docker (tests/bin/docker) keeps its containers as real little servers, a process
// each, noted in the file SERVICEMAN_TEST_STATE names: every one of them is stopped, so that a
// test leaves none behind
//
//     file   the file of a machine that has a stand-in of its own; left out, the test's
function containers_kill(file)
{
    let state;
    try {
        state = JSON.parse(fs.readFileSync((file === undefined) ? process.env.SERVICEMAN_TEST_STATE : file, 'utf8'));
    }
    catch {
        return;
    }
    for (const name of Object.keys(state.containers)) {
        const found = state.containers[name];
        if ((found.pid === null) || (found.running === false)) {
            continue;
        }
        try {
            // With all it started: each is the first of a group of its own
            process.kill(-found.pid, 'SIGKILL');
        }
        catch {
            // already gone
        }
    }
}

module.exports = containers_kill;
