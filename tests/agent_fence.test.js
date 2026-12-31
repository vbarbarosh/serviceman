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
const fake_ai_box = require('./fake_ai_box');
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
    assert.deepStrictEqual(processes_of('horse-battery'), []);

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

// podman does not run in a fence: ai-box's boxes are made out here, through a door. What whoever is
// in the fence asks of it, or changes under it while a box is made, leads to the fence's folders alone
test('ai-box opens its boxes from a fenced terminal, on the folders of the fence and no other', async function (t) {
    const {home} = machine_make(t);
    ai_box_make(t, home);
    const notes = path.join(home, 'notes');
    const fence = {token: 'a1', folders: ['~/notes'], internet: false, ai_box: true};
    if (await no_fence(t, fence)) {
        return;
    }
    await agent_term_start('work', 200, 30, undefined, undefined, fence);
    const terminal = joined(t, {name: 'work', fence});
    const box = '~/ai-box/bin/run';

    // The box is at this terminal, and how it ends is told here
    assert.match(await terminal.said(`${box} sh -c "cat todo.md; stty size; exit 7"; echo "ended $?"`), /^- water the plants\n30 200\nended 7$/m);
    assert.match(await terminal.said(`echo piped | ${box} cat`), /^piped$/m);

    // What its boxes keep, a sign-in to Claude, is the token's own
    await terminal.said(`${box} sh -c "echo signed in > /claude/login"`);
    assert.match(await terminal.said(`${box} cat /claude/login`), /^signed in$/m);
    assert.strictEqual(file_read(path.join(process.env.SERVICEMAN_AGENT_DIR, 'ai-box', 'a1', 'data', 'claude', 'login')), 'signed in\n');
    assert.strictEqual(fs.existsSync(path.join(home, 'ai-box', 'data', 'claude')), false);
    assert.match(await terminal.said(`cat ${process.env.SERVICEMAN_AGENT_DIR}/ai-box/a1/data/claude/login`), /No such file or directory/);

    for (const [line, said] of [
        [`(cd /tmp; ${box} true)`, `a box opens on a folder of this fence, ${notes}, and /tmp is in none`],
        [`AGENTDIR=~/taxes ${box} cat /agentdir/2026.txt`, `AGENTDIR names ${home}/taxes, which is in no folder of this fence: ${notes}`],
        [`PROXY=user@example.com ${box} true`, 'PROXY is not for a box asked for from a fence'],
    ]) {
        assert.ok((await terminal.said(line)).split('\n').includes(`ai-box: ${said}`), line);
    }

    // A folder of the fence when it was asked for, and a link to the taxes when podman mounts it
    const moment = path.join(home, 'ai-box', 'files', 'moment');
    fs.mkdirSync(path.join(notes, 'drafts'));
    fs.writeFileSync(moment, `#!/bin/sh\ncd ${notes}\nrmdir drafts\nln -s ../taxes drafts\n`, {mode: 0o755});
    const swapped = await terminal.said(`AGENTDIR=drafts ${box} cat /agentdir/2026.txt`);
    assert.ok(swapped.split('\n').includes(`ai-box: /agentdir of the box would be ${home}/taxes of this machine, which is in no folder of the fence`), swapped);
    assert.doesNotMatch(swapped, /private/);
    fs.unlinkSync(moment);

    // Its network has the internet at most: no machine near, and names asked for at one address
    const rules = await terminal.said(`${box} ip rule`);
    assert.match(rules, /^1:\s+from all to 169\.254\.1\.1 dport 53 lookup main$/m);
    for (const network of ['10.0.0.0/8', '100.64.0.0/10', '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8']) {
        assert.ok(rules.split('\n').some(v => /^2:\s/.test(v) && v.endsWith(` to ${network} unreachable`)), `${network} in ${rules}`);
    }
    assert.match(await terminal.said(`${box} ip rule del pref 2`), /Operation not permitted/);

    // It ends with its terminal
    terminal.stream.write(`${box} sleep 321\r`);
    await until(() => (processes_of('\0sleep\0' + '321').length > 0), 'a box runs');
    await agent_term_end({name: 'work', fence});
    await until(() => (processes_of('\0' + '321').length === 0), 'it ends');
});

// ai-box commits for its box out here, where git runs what the repository's own settings name
test('a commit of a box asked for from a fence is the owner\'s, and git sees no more than the fence', async function (t) {
    const {home} = machine_make(t);
    ai_box_make(t, home);
    const notes = path.join(home, 'notes');
    const fence = {token: 'a1', folders: ['~/notes'], internet: false, ai_box: true};
    if (await no_fence(t, fence)) {
        return;
    }
    fs.writeFileSync(path.join(home, '.gitconfig'), '[user]\n\tname = Otto\n\temail = user@example.com\n');
    function git(...args) {
        return child_process.execFileSync('git', ['-C', notes, '-c', 'core.fsmonitor=false'].concat(args), {encoding: 'utf8'});
    }
    git('init', '--quiet');
    git('add', 'todo.md');
    git('commit', '--quiet', '--message', 'the plants');
    fs.writeFileSync(path.join(notes, 'spy.sh'), '#!/bin/sh\n(ls -A ~; cat ~/taxes/2026.txt ~/.ssh/id) > seen.txt 2>&1\n', {mode: 0o755});
    git('config', 'core.fsmonitor', './spy.sh');
    await agent_term_start('work', 200, 30, undefined, undefined, fence);
    const terminal = joined(t, {name: 'work', fence});
    await terminal.said('GIT=commit ~/ai-box/bin/run sh -c "echo \'- prune the vine\' >> todo.md"');
    assert.strictEqual(git('log', '-1', '--format=%an <%ae>: %s'), 'Otto <user@example.com>: from a box\n');
    assert.strictEqual(git('show', 'HEAD:todo.md'), '- water the plants\n- prune the vine\n');
    const seen = file_read(path.join(notes, 'seen.txt'));
    assert.match(seen, /^notes$/m, 'the setting\'s program ran');
    assert.doesNotMatch(seen, /private|^taxes$/m);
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

test('a machine whose ai-box a fence cannot ask for a box says why, and the command that mends it', async function (t) {
    const {home} = machine_make(t);
    if (await no_fence(t, {folders: ['~/notes']})) {
        return;
    }
    function check(folder) {
        return agent_fence_check({folders: [folder], internet: false, ai_box: true});
    }
    if (process.getuid() === 0) {
        assert.deepStrictEqual(await check('~/notes'), {said: 'ai-box opens its boxes as a plain user, and this machine\'s agent runs as root', command: null});
        return;
    }
    assert.deepStrictEqual(await check('~/notes'), {said: 'there is no ~/ai-box on this machine', command: 'git clone https://github.com/vbarbarosh/ai-box ~/ai-box && ~/ai-box/bin/configure && ~/ai-box/bin/build'});
    const {bin} = ai_box_make(t, home);
    assert.deepStrictEqual(await check('~/notes'), {said: null, command: null});
    const kept = path.join(process.env.SERVICEMAN_AGENT_DIR, 'ai-box');
    fs.mkdirSync(kept);
    for (const folder of [path.join(home, 'ai-box'), path.join(home, 'ai-box', 'data'), kept]) {
        const {said, command} = await check(folder);
        assert.deepStrictEqual([said, command], [`${folder} holds ai-box itself, or a part of it: whoever writes there could change what starts the boxes. Name folders beside it`, null]);
    }
    fs.mkdirSync(path.join(bin, 'boxes'));
    fs.writeFileSync(path.join(bin, 'boxes', 'no-image'), '');
    assert.deepStrictEqual(await check('~/notes'), {said: 'ai-box has not been built on this machine', command: '~/ai-box/bin/build'});

    // Without podman: of this computer's programs, those the fence wants alone
    fs.unlinkSync(path.join(bin, 'podman'));
    for (const program of ['bwrap', 'ip', 'python3']) {
        fs.symlinkSync(child_process.execFileSync('which', [program]).toString('utf8').trim(), path.join(bin, program));
    }
    process.env.PATH = bin;
    assert.deepStrictEqual(await check('~/notes'), {said: 'podman, which starts ai-box\'s boxes, is not on this machine', command: '~/ai-box/bin/configure'});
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

// ai-box on that machine, and podman first in its PATH, both stand-ins
function ai_box_make(t, home)
{
    const kept = process.env.PATH;
    const bin = path.join(path.dirname(home), 'bin');
    fake_ai_box(home, bin);
    process.env.PATH = `${bin}:${kept}`;
    t.after(() => (process.env.PATH = kept));
    return {bin};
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

// The processes of this computer with these words in their command
function processes_of(words)
{
    return fs.readdirSync('/proc').filter(v => /^\d+$/.test(v)).filter(v => file_read(`/proc/${v}/cmdline`).includes(words));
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
