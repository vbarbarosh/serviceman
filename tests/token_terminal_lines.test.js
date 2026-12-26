const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const os = require('os');
const path = require('path');
const server_start = require('../src/main/src/helpers/server_start');
const terminal_cast_lines = require('../src/main/src/helpers/terminal_cast_lines');
const terminal_connect = require('../demos/terminal-client/terminal_connect');
const test = require('node:test');
const timers = require('timers/promises');
const token_terminals_dir = require('../src/main/src/helpers/token_terminals_dir');
const token_terminals_read = require('../src/main/src/helpers/token_terminals_read');
const ws = require('ws');

const AGENT = path.join(__dirname, '..', 'src', 'agent', 'index.js');
const TOKEN = '0123456789abcdef0123456789abcdef';
const SECRET = 'correct-horse-7';
const BOX = path.join(__dirname, 'bin', 'typing_box');
// What a terminal draws with and does not show: its colours, its modes, its title, the way back
// to a line's beginning
const RE_UNSEEN = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[=>]|\r/g;
const [UP, DOWN, LEFT] = ['\x1b[A', '\x1b[B', '\x1b[D'];
const [TAB, BACKSPACE, CTRL_A, CTRL_C] = ['\t', '\x7f', '\x01', '\x03'];

// One serviceman, one machine and a real bash on it for every test here: each joins a terminal
// of its own with the token, types in it, and reads what the token's history says was entered
let rig = null;

test.before(async function () {
    rig = await rig_make();
});

test.after(async function () {
    await rig.close();
});

test('a line typed letter by letter, with letters taken back, is the line that was entered', async function () {
    const work = await joined('letters');
    await work.type_letters(`echo onne${BACKSPACE}${BACKSPACE}e`);
    work.write('\r');
    await work.until(/one\n/);
    assert.deepStrictEqual(await work.entered(1), ['echo one']);
});

test('a line recalled with the arrow up and one completed with Tab are the lines the terminal showed', async function () {
    const work = await joined('recalled');
    await work.type_letters('echo recalled');
    work.write('\r');
    await work.until(/recalled\nREADY /);
    work.write(UP);
    await work.until(/echo recalled$/);
    work.write('\r');
    await work.until(/recalled\nREADY $/);
    work.write('cat long_n');
    await work.until(/long_n$/);
    work.write(TAB);
    await work.until(/^ame_of_a_note\.txt $/);
    work.write('\r');
    await work.until(/what the note says/);
    assert.deepStrictEqual(await work.entered(3), ['echo recalled', 'echo recalled', 'cat long_name_of_a_note.txt']);
});

test('a line mended in its middle, and one pasted over a line begun and taken back, are the lines as they stood', async function () {
    const work = await joined('mended');
    await work.type_letters('echo tree');
    work.write(`${LEFT}${LEFT}${LEFT}h`);
    await work.until(/h/);
    work.write('\r');
    await work.until(/three\nREADY $/);
    await work.type_letters('echo no');
    work.write('\x15');
    await work.until(/^$/);
    work.write('\x1b[200~echo pasted\x1b[201~');
    await work.until(/echo pasted$/);
    work.write('\r');
    await work.until(/pasted\nREADY $/);
    assert.deepStrictEqual(await work.entered(2), ['echo three', 'echo pasted']);
});

test('completions listed under a line draw its prompt again lower, and the line is still told', async function () {
    const work = await joined('listed');
    work.write('cat li');
    await work.until(/cat li$/);
    work.write(TAB);
    await work.until(/st_na$/);
    work.write(TAB + TAB);
    await work.until(/list_nap\.txt[\s\S]*READY cat list_na$/);
    work.write('p.txt\r');
    await work.until(/a nap/);
    assert.deepStrictEqual(await work.entered(1), ['cat list_nap.txt']);
});

test('a program that sends a command and its Enter in one message has it told, though its echo comes after', async function () {
    const work = await joined('one_message');
    work.write('echo sent $((40+2))\r');
    await work.until(/sent 42/);
    assert.deepStrictEqual(await work.entered(1), ['echo sent $((40+2))']);
});

test('a line longer than the terminal is wide is one line', async function () {
    const work = await joined('wrapped');
    const line = `echo ${'0123456789'.repeat(20)}`;
    work.write(line);
    await work.until(/0123456789 ?\r?$/);
    work.write('\r');
    await work.until(/READY $/);
    assert.deepStrictEqual(await work.entered(1), [line]);
});

// The shell draws such a line again by itself and moves down from the row it filled: to the
// terminal the rest of it is a row of its own
test('a line that grew past its row as a word was put in at its beginning is told whole', async function () {
    const work = await joined('grown');
    const line = `echo ${'0123456789'.repeat(8)}`;
    await work.type_letters(line);
    work.write(CTRL_A);
    await work.type_letters('echo and then ');
    work.write('\r');
    await work.until(/\nand then echo 0123456789[\s\S]*READY $/);
    work.write(UP);
    await work.until(/echo and then echo/);
    await work.type_letters(' at its end');
    work.write('\r');
    await work.until(/at its end\nREADY $/);
    assert.deepStrictEqual(await work.entered(2), [`echo and then ${line}`, `echo and then ${line} at its end`]);
});

test('a wide letter that has no room at the end of a row is moved to the next one, and the line has no space there', async function () {
    const work = await joined('wide');
    const lines = [0, 1].map(v => `seq 1 60 #${'x'.repeat(v)}${'日本'.repeat(40)}`);
    for (const line of lines) {
        // Its answer is longer than the screen, so nothing of the line stays on it
        work.write(`${line}\r`);
        await work.until(/\n60\nREADY $/);
        work.write(UP);
        await work.until(/日本$/);
        work.write('\r');
        await work.until(/\n60\nREADY $/);
    }
    assert.deepStrictEqual(await work.entered(4), [lines[0], lines[0], lines[1], lines[1]]);
});

test('lines typed ahead of the prompt are told each, in their order', async function () {
    const work = await joined('ahead');
    work.write('sleep 1\r');
    await work.until(/sleep 1\n/);
    work.write('echo first of two\r');
    work.write('echo second of two\r');
    await work.until(/second of two\nREADY /);
    assert.deepStrictEqual(await work.entered(3), ['sleep 1', 'echo first of two', 'echo second of two']);
});

// What comes while a program runs is shown as it comes; what was sent before that, with the
// command itself, only when the shell takes it
test('a line sent with a long command is told though one typed while it runs is shown before it', async function () {
    const work = await joined('overtaken');
    work.write('sleep 1\recho sent with it\r');
    await work.until(/sleep 1\n/);
    work.write('echo sent after\r');
    await work.until(/sent with it\n[\s\S]*sent after\nREADY /);
    assert.deepStrictEqual((await work.entered(3)).sort(), ['echo sent after', 'echo sent with it', 'sleep 1']);
});

test('what a prompt hides is said by how many characters it was, and is nowhere', async function () {
    const work = await joined('hidden');
    work.write('read -s -p "[sudo] password for user: " word; echo; echo got ${#word}\r');
    await work.until(/password for user: $/);
    await work.type_letters(SECRET);
    work.write('\r');
    await work.until(new RegExp(`got ${SECRET.length}`));

    // In one message, and with a letter taken back
    work.write('read -s -p "[sudo] password for user: " word; echo; echo got ${#word}\r');
    await work.until(/password for user: $/);
    work.write(`${SECRET}x${BACKSPACE}\r`);
    await work.until(new RegExp(`got ${SECRET.length}\\n`));
    const [first, said, second, again] = await work.entered(4);
    assert.match(first, /^read -s -p/);
    assert.match(second, /^read -s -p/);
    assert.deepStrictEqual([said, again], Array(2).fill('15 characters typed, not shown, at "[sudo] password for user:"'));
});

test('a password that is a word of its own prompt is not told by it', async function () {
    const work = await joined('word');
    work.write('read -s -p "[sudo] password for user: " word; echo; echo got ${#word}\r');
    await work.until(/password for user: $/);
    await work.type_letters('password');
    work.write('\r');
    await work.until(/got 8/);
    assert.deepStrictEqual((await work.entered(2)).slice(1), ['8 characters typed, not shown, at "[sudo] password for user:"']);
});

test('with the echo turned off, what is typed at a bare prompt is not told either', async function () {
    const work = await joined('echo_off');
    work.write('stty -echo; printf "Key: "; head -n 1 | wc -c; stty echo\r');
    await work.until(/Key: $/);
    work.write(`${SECRET}\r`);
    await work.until(/16/);
    assert.deepStrictEqual((await work.entered(2)).slice(1), ['15 characters typed, not shown, at "Key:"']);
});

test('a program with a box of its own to type in has what was typed told', async function () {
    const work = await joined('box');
    work.write(`${BOX}\r`);
    await work.until(/─╯/);
    await work.type_letters('mend the tests, all of them');
    work.write('\r');
    await work.until(/you said 27/);
    work.write('and in one message\r');
    await work.until(/you said 18/);
    work.write('go\r');
    await work.until(/you said 2\b/);
    work.write(CTRL_C);
    await work.until(/READY $/);
    assert.deepStrictEqual((await work.entered(5)).slice(1), ['mend the tests, all of them', 'and in one message', 'go', 'Ctrl-C alone']);
});

test('whoever types and closes at once is told too, and the recording has it', async function () {
    const work = await joined('closed');
    work.write('echo gone at once $((40+2))\r');
    work.close();
    assert.deepStrictEqual(await work.entered(1), ['echo gone at once $((40+2))']);
    assert.match(work.recording(), /gone at once/);
});

test('Enter alone, a line given up with Ctrl-C and one never entered are said as what they are', async function () {
    const work = await joined('others');
    work.write('\r');
    await work.until(/^\nREADY $/);
    work.write('rm -rf notes');
    await work.until(/rm -rf notes$/);
    work.write(CTRL_C);
    await work.until(/\^C[\s\S]*READY $/);
    work.write('halfway');
    await work.until(/halfway$/);
    work.close();
    assert.deepStrictEqual(await work.entered(3), ['Enter alone, at "READY"', '"rm -rf notes", then Ctrl-C', '"halfway", without Enter']);
});

test('the keys of a full-screen program are counted, for they are no line', async function () {
    const work = await joined('screen');
    work.write('printf "\\033[?1049hthe whole screen"; read -rs -d q; printf "\\033[?1049l"\r');
    await work.until(/the whole screen$/);
    work.write(`${DOWN}${DOWN}\r`);
    work.write('q');
    await work.until(/READY $/);
    work.write('echo out\r');
    await work.until(/out\nREADY $/);
    assert.deepStrictEqual((await work.entered(4)).slice(1), ['2 keys, seen in the recording', '1 key, seen in the recording, without Enter', 'echo out']);
});

test('a key taken with no Enter after it is told apart from the line typed next', async function () {
    const work = await joined('one_key');
    work.write('read -p "Go on? [y/N] " -n 1; echo; echo went\r');
    await work.until(/\[y\/N\] $/);
    work.write('y');
    await work.until(/went\nREADY $/);
    await work.type_letters('echo next');
    work.write('\r');
    await work.until(/next\nREADY $/);
    work.write('read -s -p "Pin: " -n 4; echo; echo went\r');
    await work.until(/Pin: $/);
    work.write('4711');
    await work.until(/went\nREADY $/);
    work.write('echo last\r');
    await work.until(/last\nREADY $/);
    assert.deepStrictEqual(await work.entered(6), [
        'read -p "Go on? [y/N] " -n 1; echo; echo went',
        '"y", without Enter',
        'echo next',
        'read -s -p "Pin: " -n 4; echo; echo went',
        '4 characters typed, not shown, at "Pin:", without Enter',
        'echo last',
    ]);
});

test('a token\'s terminal is recorded at both its doors, with the size it has; the owner\'s own is not', async function () {
    const {made, running} = rig;
    const url = `http://127.0.0.1:${running.port}`;
    const mine = terminal_connect({url, remote: 'vps1', name: 'owners', cols: 90, rows: 33, token: running.owner});
    await new Promise(v => mine.once('data', v));
    assert.strictEqual(records_of('owners').length, 0);

    // The other door, with no size given: it has the owner's, and then the one the owner gives it
    const stream = await call('POST', '/api/v1/remotes/vps1/terminals/owners/join', {}, made.token);
    const socket = new ws.WebSocket(`ws://127.0.0.1:${running.port}${stream.url}`, {headers: {authorization: `Bearer ${made.token}`}});
    await new Promise(v => socket.once('open', v));
    await wait_until(async () => (records_of('owners').length === 1), () => 'its recording begins');
    await wait_until(async () => (await recording_of('owners')).length === 2, () => 'its first screen is recorded');
    mine.resize(70, 20);
    await wait_until(async () => (await recording_of('owners')).some(v => (v[1] === 'r')), () => 'its new size is recorded');
    socket.close();
    mine.close();
    const [head, ...events] = await recording_of('owners');
    assert.deepStrictEqual([head.width, head.height, head.title], [90, 33, 'owners on vps1, joined with the coding agent']);
    assert.deepStrictEqual(events.filter(v => (v[1] === 'r')).map(v => v[2]), ['70x20']);
});

test('the owner reads a recording in parts or whole, and no token does, its own neither', async function () {
    const {made, running} = rig;
    const work = await joined('read');
    work.write('echo to be read\r');
    await work.until(/to be read\nREADY $/);
    await wait_until(async () => (await use_of('read') !== undefined), () => 'it is in the history while it is open');
    const use = await use_of('read');
    const at = `/api/v1/tokens/${made.item.id}/uses/${use.id}/recording`;
    await wait_until(async () => (await call('GET', at, null, running.owner)).lines.length === 1, () => 'the line is in it');
    assert.strictEqual((await call('GET', at, null, running.owner)).open, true);
    work.close();
    await wait_until(async () => ((await use_of('read')).outcome === 'ok'), () => 'the terminal is left');
    await wait_until(async () => (records_of('read').length === 0), () => 'the recording is over');

    const read = await call('GET', at, null, running.owner);
    assert.deepStrictEqual([read.open, read.parts.length, read.lines.map(v => v.what)], [false, 1, ['echo to be read']]);
    assert.ok((read.lines[0].ms > 0) && (read.lines[0].ms <= read.parts[0].to_ms), JSON.stringify(read));
    assert.match(read.dir, new RegExp(`^state/token_terminals/${made.item.id}$`));
    assert.ok(read.bytes > 0);
    const part = await asked(`${at}/${read.parts[0].part}`, running.owner);
    const whole = await asked(`${at}.cast`, running.owner);
    assert.strictEqual(part.status, 200);
    assert.deepStrictEqual(whole.body.split('\n').map(v => ((v === '') ? '' : JSON.parse(v))), part.body.split('\n').map(v => ((v === '') ? '' : JSON.parse(v))), 'one part is the whole of it');
    assert.strictEqual(whole.headers['content-disposition'], `attachment; filename="read-${use.id}.cast"`);
    assert.match(whole.body, /to be read/);

    for (const url of [at, `${at}/${read.parts[0].part}`, `${at}.cast`]) {
        assert.strictEqual((await asked(url, made.token)).status, 403, url);
        assert.strictEqual((await asked(url, null)).status, 401, url);
    }
    for (const url of [`${at}/20200101_000000_000`, `${at}/..%2F..%2Ftoken.json`, `/api/v1/tokens/${made.item.id}/uses/20200101_000000_000_0000/recording`, `/api/v1/tokens/00/uses/${use.id}/recording`]) {
        assert.strictEqual((await asked(url, running.owner)).status, 404, url);
    }
    const {terminals} = await call('GET', `/api/v1/tokens/${made.item.id}/uses?limit=0`, null, running.owner);
    assert.strictEqual(terminals.dir, `state/token_terminals/${made.item.id}`);
    assert.ok((terminals.bytes >= read.bytes) && (terminals.since_ms <= Date.parse(use.at) + 1000) && (terminals.error === null), JSON.stringify(terminals));
});

test('no file of serviceman\'s has what was typed at a prompt that hides it, nor its log', async function () {
    const files = fs.readdirSync(rig.running.app.state_dir, {recursive: true}).map(v => path.join(rig.running.app.state_dir, v)).filter(v => fs.statSync(v).isFile());
    const cast = files.filter(v => v.endsWith('.cast.gz'));
    assert.ok(cast.length > 5);
    for (const file of files) {
        const text = child_process.spawnSync('zcat', ['-f', file], {maxBuffer: 64*1024*1024}).stdout.toString('utf8');
        assert.strictEqual(text.includes(SECRET), false, file);
    }
    assert.strictEqual(rig.running.app.log_lines.join('\n').includes(SECRET), false);
});

// Joins the terminal `name` with the token, on a new bash whose prompt is `READY `
async function joined(name)
{
    let screen = '';

    const {running, made} = rig;
    const terminal = terminal_connect({url: `http://127.0.0.1:${running.port}`, remote: 'vps1', name, cols: 100, rows: 30, token: made.token});
    terminal.on('data', v => (screen += v.toString('utf8')));
    await until(/READY $/);
    return {write, type_letters, until, close: terminal.close, entered, recording};

    // What a person types: each letter once the one before it is shown, or some while after it
    // when it is not
    async function type_letters(text) {
        for (const letter of text) {
            const before = screen.length;
            terminal.write(letter);
            for (let i = 0; (i < 10) && (screen.length === before); ++i) {
                await timers.setTimeout(5);
            }
        }
    }

    // What came before is not looked through again
    function write(text) {
        screen = '';
        terminal.write(text);
    }

    async function until(re) {
        await wait_until(async () => re.test(screen.replace(RE_UNSEEN, '')), () => `${re} in ${JSON.stringify(screen)}`);
    }

    // What the token's history says was entered in this terminal, once there is so much of it
    async function entered(count) {
        let said = null;
        await wait_until(async function () {
            const answer = await call('GET', `/api/v1/tokens/${made.item.id}/uses?limit=200&each=1`, null, running.owner);
            said = answer.rows.filter(v => ((v.terminal !== null) && (v.asked.term === name))).map(v => v.what).reverse();
            return (said.length >= count);
        }, () => JSON.stringify(said));
        assert.strictEqual(said.length, count, JSON.stringify(said));
        return said;
    }

    function recording() {
        const dir = token_terminals_dir(running.app, made.item.id);
        return fs.readdirSync(dir).filter(v => v.endsWith('.cast.gz')).map(v => child_process.spawnSync('zcat', [path.join(dir, v)]).stdout.toString('utf8')).join('\n');
    }
}

// The use a terminal was joined with
async function use_of(name)
{
    const {made, running} = rig;
    const {rows} = await call('GET', `/api/v1/tokens/${made.item.id}/uses?limit=200&each=1`, null, running.owner);
    return rows.find(v => ((v.did === 'join the terminal') && (v.what === name)));
}

// The recordings of a terminal being made now
function records_of(name)
{
    return Array.from(rig.running.app.token_terminals.records).filter(v => (v.term === name));
}

// The recording of a terminal as it is on the disk by now, its header first
async function recording_of(name)
{
    const {made, running} = rig;
    const use = await use_of(name);
    const found = (use === undefined) ? [] : (await token_terminals_read(running.app, made.item.id)).filter(v => (v.use_id === use.id));
    return (found.length === 0) ? [] : (await terminal_cast_lines(found[0].file)).map(v => JSON.parse(v));
}

async function rig_make()
{
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token: TOKEN}],
        services: [],
    }, __dirname));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-token-lines-'));
    app.state_dir = path.join(dir, 'state');
    const home = path.join(dir, 'home');
    fs.mkdirSync(app.state_dir);
    fs.mkdirSync(home);
    fs.writeFileSync(path.join(home, '.bash_profile'), 'PS1="READY "; PROMPT_COMMAND=\n');
    fs.writeFileSync(path.join(home, 'long_name_of_a_note.txt'), 'what the note says\n');
    fs.writeFileSync(path.join(home, 'list_name.txt'), 'a name\n');
    fs.writeFileSync(path.join(home, 'list_nap.txt'), 'a nap\n');
    const servers = await server_start(app);
    const running = {app, port: servers.control.address().port, owner: fetch_host.OWNER_TOKEN};
    const agent = child_process.spawn(process.execPath, [AGENT, '--url', `http://127.0.0.1:${running.port}`, '--token', TOKEN], {
        stdio: 'ignore',
        env: Object.assign({}, process.env, {
            HOME: home,
            SHELL: '/bin/bash',
            SERVICEMAN_AGENT_DIR: path.join(dir, 'agent'),
            SERVICEMAN_TAILSCALE: path.join(dir, 'no-tailscale'),
            SERVICEMAN_LOG_DIR: 'none',
        }),
    });
    rig = {running};
    await wait_until(async () => (app.remote_by_name.vps1.state.phase === 'online'), () => 'vps1 dials in');
    const made = await call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['terminals']}, running.owner);
    return {running, made, close};

    async function close() {
        const {items} = await call('GET', '/api/v1/remotes/vps1/terminals', null, running.owner);
        for (const item of items) {
            await call('POST', `/api/v1/remotes/vps1/terminals/${item.name}/end`, {}, running.owner);
        }
        agent.kill('SIGKILL');
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

async function call(method, url, body, token)
{
    const answer = await fetch_host({port: rig.running.port, method, path: url, token, body: (body === null) ? undefined : JSON.stringify(body)});
    assert.strictEqual(answer.status, 200, answer.body);
    return JSON.parse(answer.body);
}

function asked(url, token)
{
    return fetch_host({port: rig.running.port, path: url, token});
}

async function wait_until(is_so, said)
{
    for (let i = 0; i < 400; ++i) {
        if (await is_so()) {
            return;
        }
        await timers.setTimeout(25);
    }
    throw new Error(`it did not come to be so in 10 s: ${said()}`);
}
