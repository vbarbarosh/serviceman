const agent_box_argv = require('./agent_box_argv');
const agent_shell = require('./agent_shell');
const child_process = require('child_process');
const last_line = require('../../helpers/last_line');

// A tar with nothing in it, as tar itself writes one: 20 blocks of zeros
const EMPTY_TAR_BYTES = 10240;

// The empty image a box runs in (agent_box_argv), made on this machine from a tar of nothing when
// it is not there yet, as by hand; nothing is downloaded, and it takes no room:
//
//     tar -cf - --files-from /dev/null | docker import - serviceman-box
async function agent_box_image(options)
{
    const there = await agent_shell([options.docker, 'image', 'inspect', '--format', '{{.Id}}', agent_box_argv.IMAGE]);
    if (there.ok) {
        return;
    }
    await new Promise(function (resolve, reject) {
        const child = child_process.spawn(options.docker, ['import', '--message', 'serviceman: the machine\'s own tar, du and rm run in it, over one folder', '-', agent_box_argv.IMAGE], {stdio: ['pipe', 'ignore', 'pipe']});
        const said = [];
        child.stderr.on('data', v => said.push(v));
        child.on('error', reject);

        // docker gone before it read the tar: its code says so
        child.stdin.on('error', () => null);
        child.on('close', function (code) {
            if (code !== 0) {
                reject(new Error(`docker import ended with ${code}: ${last_line(Buffer.concat(said).toString('utf8'))}`));
                return;
            }
            resolve();
        });
        child.stdin.end(Buffer.alloc(EMPTY_TAR_BYTES));
    });
}

module.exports = agent_box_image;
