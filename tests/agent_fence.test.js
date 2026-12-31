const agent_fence_check = require('../src/agent/src/agent_fence_check');
const agent_term_end = require('../src/agent/src/agent_term_end');
const agent_term_end_idle = require('../src/agent/src/agent_term_end_idle');
const agent_term_join = require('../src/agent/src/agent_term_join');
const agent_term_list = require('../src/agent/src/agent_term_list');
const agent_term_read = require('../src/agent/src/agent_term_read');
const agent_term_running = require('../src/agent/src/agent_term_running');
const agent_term_signal = require('../src/agent/src/agent_term_signal');
const agent_term_start = require('../src/agent/src/agent_term_start');
const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const test = require('node:test');
const timers = require('timers/promises');

const UNTIL_MS = 15000;

// What whoever holds a token with fenced terminals can reach: every way out of it was tried, and
// these are the ones a plain mistake in the fence would open
test('a fenced terminal sees its folders and the programs of the machine, and nothing else of it', async function (t) {
    const {home} = machine_make(t);
    if (await no_fence(t, {folders: ['~/notes']})) {
        return;
    }
    fs.symlinkSync('../taxes', path.join(home, 'notes', 'link'));
    const outside = child_process.spawn('sleep', ['300'], {stdio: 'ignore'});
    t.after(() => outside.kill('SIGKILL'));
    const door = net.createServer(v => v.end('serviceman'));
    await new Promise(v => door.listen(0, '127.0.0.1', v));
    t.after(() => door.close());
    const fence = {token: 'a1', folders: ['~/notes'], internet: false};
    assert.deepStrictEqual(await agent_term_start('work', 100, 30, {KEY: 'horse-battery'}, undefined, fence), {name: 'work', created: true});
    const terminal = joined(t, {name: 'work', fence});

    assert.match(await terminal.said('pwd'), new RegExp(`^${home}/notes$`, 'm'), 'it starts in the first of them');
    assert.match(await terminal.said('cat todo.md; echo "- prune the vine" >> todo.md'), /^- water the plants$/m);
    assert.strictEqual(fs.readFileSync(path.join(home, 'notes', 'todo.md'), 'utf8'), '- water the plants\n- prune the vine\n', 'what it writes is written out here');
    assert.match(await terminal.said('ls -A ~'), /^notes$/m);
    assert.doesNotMatch(await terminal.said('ls -A ~'), /taxes|\.ssh/);
    for (const file of ['~/taxes/2026.txt', '../taxes/2026.txt', 'link/2026.txt', '~/.ssh/id', '/etc/shadow', `/proc/${outside.pid}/status`, `/proc/1/root${home}/taxes/2026.txt`, path.join(process.env.SERVICEMAN_AGENT_DIR, 'fence.py')]) {
        const said = await terminal.said(`cat ${file}`);
        assert.match(said, /No such file or directory|Permission denied/, `${file}: ${said}`);
        assert.doesNotMatch(said, /private|root:/, file);
    }
    assert.match(await terminal.said(`kill ${outside.pid}`), /No such process/);
    assert.match(await terminal.said(`cat < /dev/tcp/127.0.0.1/${door.address().port}`), /Connection refused/);
    assert.match(await terminal.said('touch /usr/bin/mine'), /Read-only file system/);
    assert.match(await terminal.said('node -e "console.log(6*7)"'), /^42$/m, 'the programs of the machine run');

    // A variable it is given is its own: on no command line, and in no process out here
    assert.match(await terminal.said('echo "$KEY"'), /^horse-battery$/m);
    const told = fs.readdirSync('/proc').filter(v => /^\d+$/.test(v)).filter(v => file_read(`/proc/${v}/cmdline`).includes('horse-battery'));
    assert.deepStrictEqual(told, []);

    // The list has where its shell is, and what it is fenced in; Ctrl-C reaches what runs in it
    const [item] = (await agent_term_list()).items;
    assert.deepStrictEqual([item.name, item.cwd, item.fence], ['work', path.join(home, 'notes'), fence]);
    terminal.stream.write('sleep 200\r');
    await until(() => agent_term_running('work').includes('sleep 200'), 'what runs in it is named');
    assert.deepStrictEqual(await agent_term_end_idle({name: 'work', fence}), {ended: false, running: ['sleep 200']});
    await agent_term_signal({name: 'work', signal: 'SIGINT', to: 'foreground', fence});
    await until(async () => (await terminal.said('echo on')).includes('on'), 'Ctrl-C ends it, and the shell goes on');
    assert.deepStrictEqual(await agent_term_end({name: 'work', fence}), {ended: true});
    await until(() => (agent_term_read('work') === null), 'it ends');
});

test('a terminal is a fenced token\'s when it opened it in the folders it has now', async function (t) {
    machine_make(t);
    const fence = {token: 'a1', folders: ['~/notes'], internet: false};
    if (await no_fence(t, fence)) {
        return;
    }
    await agent_term_start('plain', 80, 24);
    await agent_term_start('work', 80, 24, undefined, undefined, fence);
    t.after(() => Promise.all(['plain', 'work'].map(v => agent_term_end({name: v}))));
    const other = {token: 'b2', folders: ['~/notes'], internet: false};
    for (const [name, asked] of [['plain', fence], ['work', other]]) {
        const refused = new RegExp(`^Error: EACCES: the terminal ${name} is not one of this token's$`);
        await assert.rejects(agent_term_start(name, 80, 24, undefined, undefined, asked), refused);
        await assert.rejects(agent_term_end({name, fence: asked}), refused);
        await assert.rejects(agent_term_end_idle({name, fence: asked}), refused);
        await assert.rejects(agent_term_signal({name, signal: 'SIGHUP', to: 'shell', fence: asked}), refused);
        assert.match(String(await new Promise(v => agent_term_join({name, fence: asked}).on('error', v))), refused);
    }
    assert.deepStrictEqual(await agent_term_start('work', 80, 24, undefined, undefined, fence), {name: 'work', created: false});
    await assert.rejects(agent_term_start('work', 80, 24, undefined, undefined, Object.assign({}, fence, {folders: ['~/taxes']})), /^Error: the terminal work was opened when its token had other folders: end it, and open it again$/);
    await assert.rejects(agent_term_start('away', 80, 24, undefined, '~/taxes', fence), /^Error: there is no folder .*\/taxes in the fence$/);
    assert.deepStrictEqual((await agent_term_list()).items.map(v => [v.name, v.fence]), [['plain', null], ['work', fence]]);
});

test('what runs in a fence is told to hang up when its terminal ends, and saves its work', async function (t) {
    const {home} = machine_make(t);
    const fence = {token: 'a1', folders: ['~/notes'], internet: false};
    if (await no_fence(t, fence)) {
        return;
    }
    fs.writeFileSync(path.join(home, 'notes', 'editor.sh'), 'trap "sleep 0.3; echo saved > draft.txt; exit" HUP\necho ready\nwhile :; do sleep 0.1; done\n');
    await agent_term_start('work', 80, 24, undefined, undefined, fence);
    const terminal = joined(t, {name: 'work', fence});
    terminal.stream.write('bash editor.sh\r');
    await until(() => /^ready/m.test(terminal.text()), 'it runs');
    await agent_term_end({name: 'work', fence});
    await until(() => (agent_term_read('work') === null), 'it ends');
    assert.strictEqual(file_read(path.join(home, 'notes', 'draft.txt')), 'saved\n');

    // Hung up while the fence is still being made, before there is a shell to hear it
    for (const pause_ms of [0, 100, 200, 300]) {
        await agent_term_start('short', 80, 24, undefined, undefined, fence);
        await timers.setTimeout(pause_ms);
        await agent_term_end({name: 'short', fence});
        await until(() => (agent_term_read('short') === null), `it ends ${pause_ms}ms after it was opened`);
    }
});

test('with the internet, a fence has no way to this machine or to one near it', async function (t) {
    const {home} = machine_make(t);
    const fence = {token: 'a1', folders: ['~/notes'], internet: true};
    if (await no_fence(t, fence)) {
        return;
    }

    // What pasta has to say never lands in a terminal, where a program may be drawing
    const pasta = child_process.execFileSync('which', ['pasta']).toString('utf8').trim();
    const kept = process.env.PATH;
    fs.mkdirSync(path.join(home, 'bin'));
    fs.writeFileSync(path.join(home, 'bin', 'pasta'), `#!/bin/sh\necho "a complaint of pasta" >&2\nexec ${pasta} "$@"\n`, {mode: 0o755});
    process.env.PATH = `${path.join(home, 'bin')}:${kept}`;
    t.after(() => (process.env.PATH = kept));
    const door = net.createServer(v => v.end('serviceman'));
    await new Promise(v => door.listen(0, '0.0.0.0', v));
    t.after(() => door.close());
    await agent_term_start('work', 100, 30, undefined, undefined, fence);
    t.after(() => agent_term_end({name: 'work'}));
    const terminal = joined(t, {name: 'work', fence});
    assert.match(await terminal.said('echo heard >&2'), /^heard$/m);
    assert.doesNotMatch(terminal.text(), /a complaint of pasta/);
    const own = Object.values(os.networkInterfaces()).flat().filter(v => (v.family === 'IPv4')).map(v => v.address);
    for (const address of own.concat('169.254.169.254', '10.0.0.1', '192.168.1.1')) {
        const said = await terminal.said(`timeout 5 cat < /dev/tcp/${address}/${door.address().port}`);
        assert.match(said, /Connection refused|No route to host|Network is unreachable|Permission denied/, `${address}: ${said}`);
        assert.doesNotMatch(said, /^serviceman/m, address);
    }
});

// Asked before a token is given a fence, and again as each terminal is made in one
test('a machine that cannot make a fence says why, and the command that mends it', async function (t) {
    const {home} = machine_make(t);
    const cases = [
        [['~/new one'], `${home}/new one is no folder of this machine`, `mkdir -p '${home}/new one'`],
        [['~/notes/todo.md'], `${home}/notes/todo.md is no folder of this machine`, null],
        [['~/'], `${home} holds your home: whoever writes there is not kept apart from this machine. Name folders in it`, null],
        [['/'], '/ holds your home: whoever writes there is not kept apart from this machine. Name folders in it', null],
        [[process.env.SERVICEMAN_AGENT_DIR], `${process.env.SERVICEMAN_AGENT_DIR} holds the fence itself: whoever writes there is not kept apart from this machine. Name folders in it`, null],
    ];
    for (const [folders, said, command] of cases) {
        assert.deepStrictEqual(await agent_fence_check({folders, internet: false}), {said, command});
    }

    // Without the programs that make it
    const bin = path.join(home, 'bin');
    fs.mkdirSync(bin);
    fs.symlinkSync(child_process.execFileSync('which', ['python3']).toString('utf8').trim(), path.join(bin, 'python3'));
    const kept = process.env.PATH;
    process.env.PATH = bin;
    t.after(() => (process.env.PATH = kept));
    const alone = await agent_fence_check({folders: ['~/notes'], internet: false});
    assert.strictEqual(alone.said, 'bubblewrap, which makes the fence, is not on this machine');
    assert.match(alone.command, /^sudo apt-get update && sudo apt-get install -y bubblewrap( && for p in bwrap; do printf .* \| sudo tee \/etc\/apparmor\.d\/\$p; sudo apparmor_parser -r \/etc\/apparmor\.d\/\$p; done)?$/);
    const both = await agent_fence_check({folders: ['~/notes'], internet: true});
    assert.strictEqual(both.said, 'bubblewrap, which makes the fence, and pasta, which brings the internet into it, and ip, which keeps it off the machines near this one, are not on this machine');
    assert.match(both.command, /^sudo apt-get update && sudo apt-get install -y bubblewrap passt iproute2/);

    // What a program says of it is one line, however many it was: the second is for a command
    for (const program of ['bwrap', 'ip']) {
        fs.symlinkSync(child_process.execFileSync('/usr/bin/which', [program], {env: {PATH: kept}}).toString('utf8').trim(), path.join(bin, program));
    }
    fs.writeFileSync(path.join(bin, 'pasta'), '#!/bin/sh\necho "no map" >&2\necho "no network" >&2\nexit 1\n', {mode: 0o755});
    const failed = await agent_fence_check({folders: ['~/notes'], internet: true});
    assert.match(failed.said, / no fence on this machine: no map; no network$/);
    assert.match(String(failed.command), /^null$|^for p in /);
    fs.unlinkSync(path.join(bin, 'python3'));
    assert.deepStrictEqual(await agent_fence_check({folders: ['~/notes'], internet: false}), {said: 'python3, which runs the fence, is not on this machine', command: 'sudo apt-get update && sudo apt-get install -y python3'});
    await assert.rejects(agent_term_start('work', 80, 24, undefined, undefined, {token: 'a1', folders: ['~/notes'], internet: false}), /^Error: python3, which runs the fence, is not on this machine: sudo apt-get update && sudo apt-get install -y python3$/);
});

// A machine of its own for one test: a home with notes to work on, and taxes and a key nobody was
// given; its agent's folder, short, for a socket's path is 108 characters at most
function machine_make(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fence-'));
    const home = path.join(dir, 'home');
    const kept = {HOME: process.env.HOME, SERVICEMAN_AGENT_DIR: process.env.SERVICEMAN_AGENT_DIR};
    for (const [name, file, text] of [['notes', 'todo.md', '- water the plants\n'], ['taxes', '2026.txt', 'private\n'], ['.ssh', 'id', 'private\n']]) {
        fs.mkdirSync(path.join(home, name), {recursive: true});
        fs.writeFileSync(path.join(home, name, file), text);
    }
    Object.assign(process.env, {HOME: home, SERVICEMAN_AGENT_DIR: path.join(dir, 'agent')});
    fs.mkdirSync(process.env.SERVICEMAN_AGENT_DIR);
    t.after(async function () {
        for (const item of (await agent_term_list()).items) {
            await agent_term_end({name: item.name});
        }
        await until(async () => ((await agent_term_list()).items.length === 0), 'the terminals end');
        for (const [name, value] of Object.entries(kept)) {
            if (value === undefined) {
                delete process.env[name];
            }
            else {
                process.env[name] = value;
            }
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return {home};
}

// True where the computer the tests run on can make no such fence: the test is skipped, and says why
async function no_fence(t, fence)
{
    const {said} = await agent_fence_check(Object.assign({internet: false}, fence));
    if (said !== null) {
        t.skip(said);
    }
    return (said !== null);
}

// A terminal joined, and what it said: said(line) runs a line in it and answers what the line
// printed, up to the prompt after it
function joined(t, target)
{
    let shown = '';
    let count = 0;

    const stream = agent_term_join(target);
    stream.on('data', v => (shown += v.toString('utf8')));
    stream.on('error', function () {});
    t.after(() => stream.destroy());
    return {stream, text, said};

    function text() {
        return shown.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '');
    }
    async function said(line) {
        const mark = `mark${++count}`;
        await until(() => /\$ $/.test(text()), 'the prompt');
        const from = text().length;
        stream.write(`${line}; echo ${mark.slice(0, 4)}''${count}\r`);
        await until(() => new RegExp(`^${mark}$`, 'm').test(text().slice(from)), `the end of ${line}: ${text().slice(from)}`);
        return text().slice(from);
    }
}

async function until(ready, what)
{
    const end = Date.now() + UNTIL_MS;
    while (!(await ready())) {
        assert.ok(Date.now() < end, `${what}: not within ${UNTIL_MS}ms`);
        await timers.setTimeout(50);
    }
}

function file_read(file)
{
    try {
        return fs.readFileSync(file, 'utf8');
    }
    catch {
        return '';
    }
}
