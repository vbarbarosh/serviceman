const assert = require('assert');
const child_process = require('child_process');
const shell_pty_argv = require('../src/helpers/shell_pty_argv');
const test = require('node:test');

// podman draws how far a download is only on a terminal that has rows and columns, and `script` begun
// on none gave it one of 0 by 0
test('a command gets a terminal with a size, its own arguments and its own exit status', function () {
    assert.match(run(['stty', 'size']).stdout, /^40 160\r?\n$/);
    assert.match(run(['printf', '%s|', 'it\'s', 'a "b" $HOME']).stdout, /^it's\|a "b" \$HOME\|$/);
    assert.strictEqual(run(['sh', '-c', 'exit 3']).status, 3);
});

// The command run as the agent runs it, with no terminal around it
function run(argv)
{
    const [command, ...args] = shell_pty_argv(argv);
    return child_process.spawnSync(command, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
}
