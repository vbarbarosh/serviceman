const EventEmitter = require('events');
const addon_serialize = require('@xterm/addon-serialize');
const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fs = require('fs');
const os = require('os');
const path = require('path');
const recording_route = require('../src/main/src/routes/recording_route');
const terminal_cast_lines = require('../src/main/src/helpers/terminal_cast_lines');
const terminal_lines_watch = require('../src/main/src/helpers/terminal_lines_watch');
const terminal_record_begin = require('../src/main/src/helpers/terminal_record_begin');
const test = require('node:test');
const timers = require('timers/promises');
const token_line_add = require('../src/main/src/helpers/token_line_add');
const token_recording_read = require('../src/main/src/helpers/token_recording_read');
const token_terminals_close = require('../src/main/src/helpers/token_terminals_close');
const token_terminals_dir = require('../src/main/src/helpers/token_terminals_dir');
const token_terminals_of = require('../src/main/src/helpers/token_terminals_of');
const token_terminals_read = require('../src/main/src/helpers/token_terminals_read');
const token_terminals_sized = require('../src/main/src/helpers/token_terminals_sized');
const token_terminals_sizes = require('../src/main/src/helpers/token_terminals_sizes');
const token_terminals_trim = require('../src/main/src/helpers/token_terminals_trim');
const token_use_add = require('../src/main/src/helpers/token_use_add');
const token_use_id = require('../src/main/src/helpers/token_use_id');
const token_use_time_from_ms = require('../src/main/src/helpers/token_use_time_from_ms');
const token_uses_read = require('../src/main/src/helpers/token_uses_read');
const xterm_headless = require('@xterm/headless');

const TOKEN_ID = '072c5107188b7f88';
const TOKEN_ID2 = '18a2f0c2b6d1e4f3';
const GIGABYTE = 1024*1024*1024;
const PART_BYTES = 8*1024*1024;

test('a terminal is recorded as an asciicast: what it showed with its times, its sizes, no character broken in two', async function (t) {
    const work = record_begin(t, {size: {cols: 100, rows: 30}});
    const euro = Buffer.from('price: 5 € — «да» 🙂\r\n');
    for (const byte of euro) {
        work.stream.emit('data', Buffer.from([byte]));
    }
    token_terminals_sized(work.app, 'vps1', 'work', {cols: 60, rows: 20});
    token_terminals_sized(work.app, 'vps1', 'work', {cols: 60, rows: 20});
    token_terminals_sized(work.app, 'vps1', 'other', {cols: 50, rows: 20});
    token_terminals_sized(work.app, 'vps2', 'work', {cols: 50, rows: 20});
    work.stream.emit('data', Buffer.from('narrower\r\n'));
    await work.record.stop();

    const [file] = files_in(work);
    const [head, ...events] = cast_read(path.join(work.dir, file));
    assert.deepStrictEqual(Object.assign({}, head, {timestamp: 0}), {version: 2, width: 100, height: 30, timestamp: 0, title: 'work on vps1, joined with the coding agent', env: {TERM: 'xterm-256color'}});
    assert.ok(Math.abs(Date.now()/1000 - head.timestamp) < 60);
    assert.ok(events.every((v, i) => ((i === 0) || (v[0] >= events[i - 1][0]))), 'the times go on');
    assert.strictEqual(events.filter(v => (v[1] === 'o')).map(v => v[2]).join(''), 'price: 5 € — «да» 🙂\r\nnarrower\r\n');
    assert.deepStrictEqual(events.filter(v => (v[1] !== 'o')).map(v => v.slice(1)), [['r', '60x20']], 'a size it has already is no event, nor another terminal\'s');
    assert.deepStrictEqual(work.shown.join(''), euro.toString('latin1') + 'narrower\r\n', 'and the pane had every byte as it came');

    assert.strictEqual(file, `${work.use.id}.${token_use_time_from_ms(Date.parse(work.use.recorded))}.cast.gz`);
    assert.strictEqual(fs.statSync(work.dir).mode & 0o777, 0o700);
    assert.strictEqual(fs.statSync(path.dirname(work.dir)).mode & 0o777, 0o700);
    assert.strictEqual(fs.statSync(path.join(work.dir, file)).mode & 0o777, 0o600);
});

test('a recording is there to be read while its terminal is open, and is whole should serviceman be killed then', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    work.stream.emit('data', Buffer.from('so far\r\n'));
    await wait_until(async () => ((files_in(work).length === 1) && ((await terminal_cast_lines(path.join(work.dir, files_in(work)[0]))).length === 2)));

    // Copied as it stands, as a killed serviceman leaves it: zcat shows it, and says it ends early
    const [file] = files_in(work);
    const left = path.join(work.app.state_dir, 'left.cast.gz');
    fs.copyFileSync(path.join(work.dir, file), left);
    const read = child_process.spawnSync('zcat', [left]);
    assert.match(read.stdout.toString('utf8'), /so far/);
    assert.match(read.stderr.toString('utf8'), /unexpected end of file/);
    assert.strictEqual((await token_recording_read(work.app, TOKEN_ID, work.use.id)).parts.length, 1);
});

test('a long recording goes on in a new part, and each part plays by itself: it begins with the screen as it stood', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    work.stream.emit('data', Buffer.from('\x1b[2J\x1b[Hstays at the top\x1b[?25l\x1b[2;24r'));
    const redraw = Array.from({length: 20}, (v, i) => `\x1b[${i + 3};1H\x1b[3${i % 8}m${'▓'.repeat(60)}\x1b[0m`).join('');
    const count = Math.ceil(2.5*PART_BYTES/Buffer.byteLength(JSON.stringify(redraw)));
    for (let i = 0; i < count; ++i) {
        work.stream.emit('data', Buffer.from(`${redraw}\x1b[24;1Hframe ${i}`));
        await new Promise(v => setImmediate(v));
    }
    await work.record.stop();

    const files = files_in(work);
    assert.strictEqual(files.length, 3);
    const played = files.map(v => cast_read(path.join(work.dir, v)).slice(1).map(vv => vv[2]).join(''));
    for (const file of files) {
        const [head, ...events] = cast_read(path.join(work.dir, file));
        assert.deepStrictEqual([head.width, head.height, events[0][0]], [80, 24, (file === files[0]) ? events[0][0] : 0]);
        const end = await screen_after(events.map(v => v[2]).join(''));
        assert.match(end, /stays at the top/);
        assert.match(end, /frame \d+/);
        assert.match(events[0][2], /\x1b\[2;24r(?:\x1b\[\d+;\d+H)?.*\x1b\[\?25l$|\x1b\[\?25l\x1b\[2;24r$/, 'the rows kept from scrolling and the hidden cursor are as they were');
        if (file === files[2]) {
            assert.strictEqual(end, await screen_after(played.join('\x1bc')), 'the last screen is the same, played whole or from the last part');
        }
    }

    // One after another they are one recording, with no wait between them
    const {parts} = await token_recording_read(work.app, TOKEN_ID, work.use.id);
    assert.ok(parts.every((v, i) => ((i === 0) || ((v.from_ms - parts[i - 1].to_ms) < 1000))), JSON.stringify(parts));
});

test('a part never ends in the middle of an escape sequence', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    const line = `${'0123456789'.repeat(7)}\r\n`;
    work.stream.emit('data', Buffer.from(line.repeat(Math.ceil(PART_BYTES/line.length))));
    await wait_until(async () => (files_in(work).length === 1));
    work.stream.emit('data', Buffer.from('\x1b[3'));
    work.stream.emit('data', Buffer.from('1mred\x1b[0m\r\nafter'));
    await work.record.stop();
    const parts = files_in(work).map(v => cast_read(path.join(work.dir, v)));
    assert.strictEqual(parts.length, 2);
    const end = await screen_after(parts[1].slice(1).map(v => v[2]).join(''));
    assert.match(end, /\x1b\[31mred/);
    assert.strictEqual(parts[1][1][2].includes('red'), false, 'it is not on the screen the part begins with');
    assert.ok(parts.every(v => (v.map(vv => vv[2]).join('').endsWith('\x1b[3') === false)));
});

test('a disk that takes no recording leaves the terminal as it is: the use says why, and the log', async function (t) {
    const app = app_make(t);
    fs.mkdirSync(path.join(app.state_dir, 'token_terminals'), {mode: 0o500});
    const work = record_begin(t, {app, size: {cols: 80, rows: 24}});
    work.stream.emit('data', Buffer.from('READY '));
    work.record.stream.write('ls\r');
    work.stream.emit('data', Buffer.from('ls\r\nnotes\r\n'));
    await wait_until(async () => (work.use.not_recorded !== null));
    assert.match(work.use.not_recorded, /EACCES/);
    assert.strictEqual(work.shown.join(''), 'READY ls\r\nnotes\r\n');
    assert.deepStrictEqual(work.stream.typed, ['ls\r']);
    await token_terminals_close(app);
    assert.strictEqual(app.log_lines.filter(v => v.includes(`[terminal_record_error] token=${TOKEN_ID} use=${work.use.id} reason=`)).length, 1);
    assert.strictEqual(app.log_lines.filter(v => v.includes(`[terminal_commands_error] token=${TOKEN_ID} use=${work.use.id} reason=`)).length, 1);

    // What was entered is in the history all the same, whose folder is another
    assert.deepStrictEqual((await history_read(app)).map(v => [v.did, v.what]), [['type in the terminal', 'ls']]);

    // Whoever asks for the recording is told why there is none
    token_use_add(app, TOKEN_ID, work.use);
    assert.deepStrictEqual(await recording_asked(app, work.use.id), {status: 404, body: {error: 'no recording of this use is kept', not_recorded: work.use.not_recorded}});
});

test('a disk that fills up while a recording is written ends that part, says so, and a minute later the next is begun', async function (t) {
    t.mock.timers.enable({apis: ['Date'], now: Date.now()});
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    work.stream.emit('data', Buffer.from('before\r\n'));
    await wait_until(async () => (files_in(work).length === 1));

    // The stand-in for a full disk: the descriptor the part is written to is closed under it
    const fd = fs.readdirSync('/proc/self/fd').find(v => (link_of(v) === path.join(work.dir, files_in(work)[0])));
    fs.closeSync(Number(fd));
    work.stream.emit('data', Buffer.from('lost\r\n'));
    await wait_until(async () => (work.use.not_recorded !== null));
    assert.match(work.use.not_recorded, /EBADF/);
    work.stream.emit('data', Buffer.from('shown still\r\n'));
    t.mock.timers.tick(61*1000);
    work.stream.emit('data', Buffer.from('and recorded\r\n'));
    await work.record.stop();
    assert.strictEqual(work.shown.join(''), 'before\r\nlost\r\nshown still\r\nand recorded\r\n');
    const files = files_in(work);
    assert.strictEqual(files.length, 2);
    const played = cast_read(path.join(work.dir, files[1])).slice(1).map(v => v[2]).join('');
    assert.strictEqual(await screen_after(played), await screen_after(work.shown.join('')), 'it begins with the screen as it stood');
});

test('recordings take 10 GB together at most: the oldest parts go, whoever\'s they are, never one being written, nor a commands.log', async function (t) {
    const app = app_make(t);
    const old = ['20260101_000000_000_0001.20260101_000000_000', '20260102_000000_000_0002.20260102_000000_000', '20260102_000000_000_0002.20260103_000000_000'];
    for (const [id, name] of [[TOKEN_ID, old[0]], [TOKEN_ID2, old[1]], [TOKEN_ID2, old[2]]]) {
        const dir = token_terminals_dir(app, id);
        fs.mkdirSync(dir, {recursive: true});
        fs.writeFileSync(path.join(dir, 'commands.log'), 'a line\n');
        fs.writeFileSync(path.join(dir, `${name}.cast.gz`), '');
        fs.truncateSync(path.join(dir, `${name}.cast.gz`), 4*GIGABYTE);
    }
    const work = record_begin(t, {app, size: {cols: 80, rows: 24}});
    work.stream.emit('data', Buffer.from('new\r\n'));
    await wait_until(async () => app.log_lines.some(v => v.includes('[terminal_records_dropped] parts=1 bytes=4294967296')));
    const left = (await token_terminals_read(app)).map(v => `${v.id}/${v.use_id}`);
    assert.deepStrictEqual(left, [`${TOKEN_ID2}/20260102_000000_000_0002`, `${TOKEN_ID2}/20260102_000000_000_0002`, `${TOKEN_ID}/${work.use.id}`]);
    assert.strictEqual(fs.readFileSync(path.join(work.dir, 'commands.log'), 'utf8'), 'a line\n');
    const sizes = await token_terminals_sizes(app);
    assert.deepStrictEqual([sizes.get(TOKEN_ID2).bytes, sizes.get(TOKEN_ID2).since], [8*GIGABYTE, '20260102_000000_000']);
    assert.ok(sizes.get(TOKEN_ID).bytes < 1000);

    // The one being written is the only one there is, and larger than all of it may be: it stays
    await work.record.stop();
    const only = record_begin(t, {app, size: {cols: 80, rows: 24}});
    only.stream.emit('data', Buffer.from('more\r\n'));
    await wait_until(async () => files_in(only).some(v => v.startsWith(only.use.id)));
    fs.truncateSync(path.join(only.dir, files_in(only).find(v => v.startsWith(only.use.id))), 11*GIGABYTE);
    app.token_terminals.sizes_by_id.get(TOKEN_ID).bytes = 11*GIGABYTE;
    app.token_terminals.trimmed_at = 0;
    await token_terminals_trim(app);
    assert.deepStrictEqual((await token_terminals_read(app)).map(v => v.use_id), [only.use.id]);
});

test('commands.log has a line for each line entered, and nothing entered makes a second one or another\'s', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    const at = Date.parse('2026-01-02T03:04:05.123Z');
    const said = [
        {line: 'npm test'},
        {hidden: 14, prompt: '[sudo] password for user:'},
        {line: 'echo a\n2026-01-02T03:04:06.000Z vps1 work $ forged\r\x1b[2K\u202eback\u2028'},
        {line: '', prompt: 'Go on? [Y/n]'},
        {line: 'rm -rf notes', end: 'Ctrl-C'},
        {keys: 1, end: ''},
        {line: '14 characters typed, not shown'},
    ];
    for (const item of said) {
        token_line_add(work.app, work.about, Object.assign({at, end: 'Enter', line: null, hidden: null, keys: null, prompt: ''}, item));
    }
    await token_terminals_close(work.app);
    const file = path.join(work.dir, 'commands.log');
    assert.deepStrictEqual(fs.readFileSync(file, 'utf8').split('\n'), [
        '2026-01-02T03:04:05.123Z vps1 work $ npm test',
        '2026-01-02T03:04:05.123Z vps1 work * 14 characters typed, not shown, at "[sudo] password for user:"',
        '2026-01-02T03:04:05.123Z vps1 work $ echo a\\n2026-01-02T03:04:06.000Z vps1 work $ forged\\r\\x1b[2K\\u202eback\\u2028',
        '2026-01-02T03:04:05.123Z vps1 work * Enter alone, at "Go on? [Y/n]"',
        '2026-01-02T03:04:05.123Z vps1 work * "rm -rf notes", then Ctrl-C',
        '2026-01-02T03:04:05.123Z vps1 work * 1 key, seen in the recording, without Enter',
        '2026-01-02T03:04:05.123Z vps1 work $ 14 characters typed, not shown',
        '',
    ]);
    assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
});

test('a line entered is a use of its own in the history, never folded in with the same one, and is found by its words', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    const long = `echo ${'x'.repeat(5000)}`;
    for (const line of ['npm test', 'npm test', long]) {
        token_line_add(work.app, work.about, {at: Date.now(), end: 'Enter', line, hidden: null, keys: null, prompt: '$ '});
    }
    await token_terminals_close(work.app);
    const rows = await history_read(work.app);
    assert.deepStrictEqual(rows.map(v => [v.did, v.what.length, v.times, v.outcome, v.change, v.remote, v.asked.term, v.terminal]), [
        ['type in the terminal', 1001, 1, 'ok', true, 'vps1', 'work', work.use.id],
        ['type in the terminal', 8, 1, 'ok', true, 'vps1', 'work', work.use.id],
        ['type in the terminal', 8, 1, 'ok', true, 'vps1', 'work', work.use.id],
    ]);
    assert.strictEqual((await history_read(work.app, 'npm type')).length, 2);
    assert.ok(fs.readFileSync(path.join(work.dir, 'commands.log'), 'utf8').includes(long), 'the whole of it is in commands.log');
});

test('the index of a recording has its lines at their moments, and every wait over two seconds shortened to two', async function (t) {
    const app = app_make(t);
    const use = use_make(Date.parse('2026-01-02T03:04:05.000Z'));
    const about = about_make(use);
    const dir = token_terminals_dir(app, TOKEN_ID);
    fs.mkdirSync(dir, {recursive: true});
    const parts = [
        ['20260102_030405_000', [[1, 'o', '$ '], [31, 'o', 'ls\r\n'], [31.5, 'o', 'notes\r\n']]],
        ['20260102_030505_000', [[0, 'o', '$ '], [0, 'o', 'pwd\r\n'], [1.25, 'o', 'end']]],
    ];
    for (const [time, events] of parts) {
        fs.writeFileSync(path.join(dir, `${use.id}.${time}.cast`), `${[{version: 2, width: 80, height: 24}].concat(events).map(v => JSON.stringify(v).replace(/^\[(\d+),/, '[$1.000,')).join('\n')}\n`);
        child_process.execFileSync('gzip', [path.join(dir, `${use.id}.${time}.cast`)]);
    }
    for (const [line, second] of [['before it', -1], ['ls', 30], ['pwd', 50]]) {
        token_line_add(app, about, {at: Date.parse(use.at) + second*1000, end: 'Enter', line, hidden: null, keys: null, prompt: ''});
    }
    const recording = await token_recording_read(app, TOKEN_ID, use.id);
    assert.deepStrictEqual(recording.parts.map(v => [v.part, v.from_ms, v.to_ms, v.from_short_ms, v.to_short_ms]), [
        ['20260102_030405_000', 0, 31500, 0, 3500],
        ['20260102_030505_000', 60000, 61250, 5500, 6750],
    ]);
    assert.deepStrictEqual(recording.lines.map(v => [v.what, v.ms, v.short_ms]), [['before it', null, null], ['ls', 30000, 3000], ['pwd', 50000, 5500]]);

    // The page plays by the same two times
    const {default: cast_part} = await import('../src/main/public/cast_part.js');
    const played = await Promise.all((await token_terminals_read(app, TOKEN_ID)).map(async (v, i) => cast_part((await terminal_cast_lines(v.file)).join('\n'), recording.parts[i], recording.wait_ms)));
    assert.deepStrictEqual(played.map(v => v.events.map(vv => [vv.ms, vv.short_ms])), [
        [[1000, 1000], [31000, 3000], [31500, 3500]],
        [[60000, 5500], [60000, 5500], [61250, 6750]],
    ]);

    // One the disk does not give is said in words, as anything else the page asks for
    token_use_add(app, TOKEN_ID, use);
    fs.chmodSync(path.join(dir, `${use.id}.20260102_030405_000.cast.gz`), 0o000);
    const {body, status} = await recording_asked(app, use.id, '/20260102_030405_000');
    assert.strictEqual(status, 500);
    assert.match(body.error, /^EACCES: permission denied/);
    assert.strictEqual(await token_recording_read(app, TOKEN_ID, '20260102_030405_000_zzzz'), null);
});

test('a part that did not change is not unpacked again for the index, and one that grew is', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    work.stream.emit('data', Buffer.from('one\r\n'));
    await wait_until(async () => (files_in(work).length === 1));
    const file = path.join(work.dir, files_in(work)[0]);
    await wait_until(async () => (await terminal_cast_lines(file)).length === 2);
    const before = await token_recording_read(work.app, TOKEN_ID, work.use.id);
    const {times_by_file} = token_terminals_of(work.app);
    const held = times_by_file.get(file);
    await token_recording_read(work.app, TOKEN_ID, work.use.id);
    assert.strictEqual(times_by_file.get(file), held);
    await timers.setTimeout(20);
    work.stream.emit('data', Buffer.from('two\r\n'));
    await wait_until(async () => (await terminal_cast_lines(file)).length === 3);
    const after = await token_recording_read(work.app, TOKEN_ID, work.use.id);
    assert.ok(after.parts[0].to_ms > before.parts[0].to_ms, JSON.stringify([before, after]));
    await work.record.stop();
});

test('a line nothing answers is told once the terminal is over: hidden, unless its word stood somewhere', async function () {
    const work = watch_make();
    await work.show('Password: ');
    work.watch.typed('hunter2', 1000);
    work.watch.typed('\r', 2000);
    await work.show('\x1b[2J\x1b[Hwelcome');
    assert.deepStrictEqual([work.found, work.watch.is_waiting()], [[], true]);
    work.watch.close();
    assert.deepStrictEqual(work.found, [{at: 2000, end: 'Enter', line: null, hidden: 7, keys: null, prompt: 'Password:'}]);

    const shown = watch_make();
    await shown.show('login: ');
    shown.watch.typed('user\r', 1000);
    await shown.show('\x1b[2J\x1b[Hthe user of this machine');
    shown.watch.close();
    assert.deepStrictEqual(shown.found.map(v => [v.line, v.hidden, v.keys]), [[null, null, 5 - 1]], 'it may be what was typed, and may not');
});

test('what a terminal answers its program by itself is typed by nobody', async function () {
    const work = watch_make();
    await work.show('$ ');
    for (const answer of ['\x1b[?1;2c', '\x1b[>0;276;0c', '\x1b[24;80R', '\x1b[I', '\x1b[O', '\x1b]11;rgb:1818/1717/1b1b\x07', '\x1b[<35;10;5M', '\x1bP1$r0m\x1b\\', '\x1b[?2026;2$y']) {
        work.watch.typed(answer, 1000);
    }
    work.watch.typed('ls', 1000);
    await work.show('ls');
    work.watch.typed('\r', 2000);
    assert.deepStrictEqual(work.found.map(v => [v.line, v.keys, v.prompt]), [['ls', null, '$']]);
    work.watch.close();
});

test('a prompt that shows a mark for each character hides them all the same', async function () {
    const work = watch_make();
    await work.show('Passphrase: ');
    for (const letter of 'hunter2') {
        work.watch.typed(letter, 1000);
        await work.show('*');
    }
    work.watch.typed('\r', 2000);
    await work.show('\r\nok\r\n');
    assert.deepStrictEqual(work.found.map(v => [v.line, v.hidden]), [[null, 7]]);
    work.watch.close();
});

test('output that comes faster than it is recorded holds the terminal back, and all of it is recorded', async function (t) {
    const work = record_begin(t, {size: {cols: 80, rows: 24}});
    const chunk = Buffer.from(`${'x'.repeat(78)}\r\n`.repeat(12800));
    for (let i = 0; i < 40; ++i) {
        work.stream.emit('data', chunk);
    }
    assert.strictEqual(work.stream.is_paused, true);
    work.record.stream.resume();
    assert.strictEqual(work.stream.is_paused, true, 'the pane has room, the recording none');
    await wait_until(async () => (work.stream.is_paused === false));
    await work.record.stop();
    const shown = files_in(work).flatMap(v => cast_read(path.join(work.dir, v)).slice(1)).map(v => v[2]).join('');
    assert.ok(shown.split('x'.repeat(78)).length > 40*12800, 'every line is in it');
});

// serviceman with no door open, on a state folder of its own
function app_make(t)
{
    const app = app_from_config(config_from_json({remotes: [{name: 'vps1', token: '0123456789abcdef0123456789abcdef'}], services: []}, __dirname));
    app.state_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-token-terminals-'));
    t.after(async function () {
        await token_terminals_close(app);
        fs.rmSync(app.state_dir, {recursive: true, force: true});
    });
    return app;
}

// A terminal joined with a token, on a stand-in for the stream from its machine: {app, use,
// about, stream, record, shown, dir}, `shown` what its pane had
function record_begin(t, options)
{
    const app = (options.app === undefined) ? app_make(t) : options.app;
    const use = use_make(Date.now());
    const about = Object.assign(about_make(use), {size: options.size});
    const stream = Object.assign(new EventEmitter(), {
        typed: [],
        is_paused: false,
        pause: function () {
            stream.is_paused = true;
        },
        resume: function () {
            stream.is_paused = false;
        },
        write: function (text) {
            stream.typed.push(text);
        },
        destroy: function () {
            stream.emit('close');
        },
    });
    const shown = [];
    const record = terminal_record_begin(app, stream, about);
    record.stream.on('data', v => shown.push(v.toString('latin1')));
    return {app, use, about, stream, record, shown, dir: token_terminals_dir(app, TOKEN_ID)};
}

function use_make(ms)
{
    return {
        id: token_use_id(ms),
        at: new Date(ms).toISOString(),
        method: 'GET',
        upgrade: 'websocket',
        path: '/api/v1/shell?remote=vps1&term=work',
        right: 'terminals',
        remote: 'vps1',
        asked: {term: 'work'},
        status: 101,
        from: '127.0.0.1',
        agent: null,
        group: null,
        recorded: null,
        not_recorded: null,
    };
}

function about_make(use)
{
    return {token: {id: TOKEN_ID, label: 'the coding agent'}, use, remote: 'vps1', term: 'work'};
}

// GET …/recording of a use, or a part of it, as the owner's page asks it
async function recording_asked(app, use_id, part = '')
{
    const out = {status: null, body: null};
    const res = {
        writeHead: function (status) {
            out.status = status;
        },
        end: function (text) {
            out.body = JSON.parse(text);
        },
    };
    const url = new URL(`http://serviceman.localhost/api/v1/tokens/${TOKEN_ID}/uses/${use_id}/recording${part}`);
    assert.strictEqual(await recording_route(app, {method: 'GET'}, res, url), true);
    return out;
}

function files_in(work)
{
    return fs.existsSync(work.dir) ? fs.readdirSync(work.dir).filter(v => v.endsWith('.cast.gz')).sort() : [];
}

function link_of(fd)
{
    try {
        return fs.readlinkSync(`/proc/self/fd/${fd}`);
    }
    catch {
        return null;
    }
}

// As `zcat` gives it: the header, then the events
function cast_read(file)
{
    const lines = child_process.execFileSync('zcat', [file], {maxBuffer: 256*1024*1024}).toString('utf8').split('\n');
    assert.strictEqual(lines.pop(), '', 'the last line is whole');
    return lines.map(v => JSON.parse(v));
}

async function screen_after(text)
{
    const terminal = new xterm_headless.Terminal({cols: 80, rows: 24, scrollback: 0, allowProposedApi: true});
    const serialize = new addon_serialize.SerializeAddon();
    terminal.loadAddon(serialize);
    await new Promise(v => terminal.write(text, v));
    return serialize.serialize();
}

function watch_make()
{
    const found = [];
    const terminal = new xterm_headless.Terminal({cols: 80, rows: 24, scrollback: 100, allowProposedApi: true});
    const watch = terminal_lines_watch(terminal, v => found.push(v));
    return {found, watch, show};

    async function show(text) {
        await new Promise(v => terminal.write(text, v));
        watch.drawn();
    }
}

async function history_read(app, find = '')
{
    return (await token_uses_read(app, TOKEN_ID, {before: null, from_ms: null, to_ms: null, show: 'all', find, each: false, tz: 'UTC', limit: 50})).rows;
}

async function wait_until(is_so)
{
    for (let i = 0; i < 400; ++i) {
        if (await is_so()) {
            return;
        }
        await timers.setTimeout(25);
    }
    throw new Error('it did not come to be so in 10 s');
}
