const fs = require('fs');
const path = require('path');

const FIXTURES = path.join(__dirname, 'fixtures');

// ai-box in the home of a test's machine, built: its stand-in, and in a folder of its own the one
// for podman, which that machine has to have first in its PATH
//
//     fake_ai_box(path.join(dir, 'home'), path.join(dir, 'bin'))
function fake_ai_box(home, bin)
{
    const claude = path.join(home, 'ai-box', 'data', 'extras', 'npm', 'current', 'bin', 'claude');
    for (const folder of [path.join(home, 'ai-box', 'bin'), path.join(home, 'ai-box', 'files'), path.dirname(claude), bin]) {
        fs.mkdirSync(folder, {recursive: true});
    }
    fs.copyFileSync(path.join(FIXTURES, 'ai_box', 'bin', 'run'), path.join(home, 'ai-box', 'bin', 'run'));
    fs.copyFileSync(path.join(FIXTURES, 'ai_box_podman', 'podman'), path.join(bin, 'podman'));
    fs.writeFileSync(claude, '#!/bin/sh\n', {mode: 0o755});
}

module.exports = fake_ai_box;
