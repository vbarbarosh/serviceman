const agent_fs_path = require('../src/agent/src/agent_fs_path');
const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const day_begin_ms = require('../src/main/src/helpers/day_begin_ms');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const module_mount_of = require('../src/main/src/helpers/module_mount_of');
const net = require('net');
const os = require('os');
const path = require('path');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');
const token_terminals_dir = require('../src/main/src/helpers/token_terminals_dir');
const token_terminals_of = require('../src/main/src/helpers/token_terminals_of');
const token_use_add = require('../src/main/src/helpers/token_use_add');
const token_use_asked = require('../src/main/src/helpers/token_use_asked');
const token_use_outcome = require('../src/main/src/helpers/token_use_outcome');
const token_use_path = require('../src/main/src/helpers/token_use_path');
const token_use_read = require('../src/main/src/helpers/token_use_read');
const token_use_said = require('../src/main/src/helpers/token_use_said');
const token_use_time_from_ms = require('../src/main/src/helpers/token_use_time_from_ms');
const token_uses_close = require('../src/main/src/helpers/token_uses_close');
const token_uses_dir = require('../src/main/src/helpers/token_uses_dir');
const token_uses_flush = require('../src/main/src/helpers/token_uses_flush');
const token_uses_of = require('../src/main/src/helpers/token_uses_of');
const token_uses_read = require('../src/main/src/helpers/token_uses_read');
const token_uses_sweep = require('../src/main/src/helpers/token_uses_sweep');

const TOKEN = '0123456789abcdef0123456789abcdef';
const TOKEN2 = 'fedcba9876543210fedcba9876543210';

// When a token was used and with what command, in full
test('a token\'s history has every use of it, the newest first: the command in words and as it was sent, the answer, how long, how much, from where', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['status', 'files', 'forwards_read'], folders: ['~/notes', '/etc']});
    const agent = {'user-agent': 'notes-agent/2.1'};
    assert.deepStrictEqual((await uses_read(running, made)).rows, [], 'none before it is used');

    assert.strictEqual((await call(running, 'GET', '/api/v1/status', null, made.token, agent)).status, 200);
    assert.strictEqual((await call(running, 'POST', '/api/v1/remotes/vps1/fs/mkdir', {path: '~/notes', password: 'hunter2'}, made.token, agent)).status, 409);
    assert.strictEqual((await call(running, 'GET', '/api/v1/remotes/vps2/fs?path=%2Fetc', null, made.token, agent)).status, 403);
    assert.strictEqual((await call(running, 'GET', '/api/v1/secrets?word=hunter2', null, made.token)).status, 403);

    const {counts, kept, rows} = await uses_read(running, made);
    assert.deepStrictEqual(rows.map(v => [v.method, v.path, v.did, v.what, v.remote, v.status, v.outcome]), [
        ['GET', '/api/v1/secrets?word=***', null, '', null, 403, 'refused'],
        ['GET', '/api/v1/remotes/vps2/fs?path=%2Fetc', 'list folder', '/etc', 'vps2', 403, 'refused'],
        ['POST', '/api/v1/remotes/vps1/fs/mkdir', 'create folder', '~/notes', 'vps1', 409, 'failed'],
        ['GET', '/api/v1/status', 'read status', '', null, 200, 'ok'],
    ]);
    assert.deepStrictEqual(rows.map(v => v.error), ['the token "the notes agent" has no right to this', 'the token "the notes agent" may not see vps2', 'vps1 is offline', null]);
    assert.deepStrictEqual(rows[2].asked, {path: '~/notes'}, 'what the route takes, and no other field');
    assert.deepStrictEqual(rows.map(v => v.agent), [null, 'notes-agent/2.1', 'notes-agent/2.1', 'notes-agent/2.1']);
    for (const row of rows) {
        assert.deepStrictEqual([row.from, row.times, row.since], ['127.0.0.1', 1, row.at]);
        assert.ok(Number.isInteger(row.ms) && (row.ms >= 0) && (row.ms < 5000), `took ${row.ms} ms`);
        assert.ok(Math.abs(Date.now() - Date.parse(row.at)) < 60000);

        // The group its lines are under in serviceman's own log
        assert.strictEqual(running.app.log_lines.some(v => v.includes(`[${row.group}]`) && v.includes('control_token_')), true);
    }
    assert.strictEqual(rows[2].in, Buffer.byteLength(JSON.stringify({path: '~/notes', password: 'hunter2'})), 'the bytes of its body');
    assert.ok(rows[3].out > 100, 'and of the answer');

    const hours = Object.values(counts.hours);
    assert.deepStrictEqual(['uses', 'changes', 'refused', 'failed'].map(v => hours.reduce((sum, vv) => sum + vv[v], 0)), [4, 1, 2, 1]);
    assert.strictEqual(counts.used_at, rows[0].at);
    assert.ok(kept.bytes > 0);
    assert.strictEqual(kept.dir, path.relative(path.dirname(running.app.state_dir), token_uses_dir(running.app, made.item.id)));
    assert.strictEqual(kept.since_ms, Date.parse(rows[3].at), 'since the first of them');
    assert.deepStrictEqual(rows.map(v => v.change), [false, false, true, false], 'what may have changed something');

    // One of them, by its id, and the file of serviceman's own log its lines are in, once it writes one
    const at_one = `/api/v1/tokens/${made.item.id}/uses/${rows[2].id}`;
    const one = JSON.parse((await call(running, 'GET', at_one, null, running.owner)).body);
    assert.deepStrictEqual([one.use.id, one.use.did, one.use.what, one.use.right, one.use.error, one.log], [rows[2].id, 'create folder', '~/notes', 'files', 'vps1 is offline', null]);
    const at = new Date(rows[2].at);
    const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(v => String(v).padStart(2, '0')).join('');
    for (const [dir, log] of [[path.join(running.app.state_dir, 'logs'), `${path.basename(running.app.state_dir)}/logs/${day}.log`], ['/var/log/serviceman', `/var/log/serviceman/${day}.log`]]) {
        running.app.file_log = {dir, day: null, stream: null, dead: true};
        assert.strictEqual(JSON.parse((await call(running, 'GET', at_one, null, running.owner)).body).log, log);
    }
    assert.strictEqual((await call(running, 'GET', `/api/v1/tokens/${made.item.id}/uses/20200101_000000_000_0000`, null, running.owner)).status, 404);
    assert.strictEqual((await call(running, 'GET', `/api/v1/tokens/${made.item.id}/uses/..%2Fcounts`, null, running.owner)).status, 404);
});

test('the history is the owner\'s to read, of a token that is or was; a question it cannot answer is a 400', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['*'], rights: control_route_right.RIGHTS, folders: ['~/notes']});
    const address = `/api/v1/tokens/${made.item.id}/uses`;
    for (const asked of [address, `${address}?limit=1`, `${address}/20260102_030405_123_0000`]) {
        const own = await call(running, 'GET', asked, null, made.token);
        assert.deepStrictEqual([own.status, JSON.parse(own.body).error], [403, 'the token "the notes agent" has no right to this'], asked);
        assert.strictEqual((await call(running, 'GET', asked, null, null)).status, 401);
    }
    const none = await call(running, 'GET', '/api/v1/tokens/0123456789abcdef/uses', null, running.owner);
    assert.deepStrictEqual([none.status, JSON.parse(none.body).error], [404, 'no token 0123456789abcdef']);
    for (const query of ['show=none', 'before=last', 'before=..%2F..', 'limit=201', 'limit=-1', 'limit=ten', 'from=now', 'to=1.5', 'from=8640000000000001', 'hours_from=9007199254740991', 'hours_from=today', 'tz=', 'tz=Nowhere%2FAt_all']) {
        const answer = await call(running, 'GET', `${address}?${query}`, null, running.owner);
        assert.strictEqual(answer.status, 400, query);
        assert.match(JSON.parse(answer.body).error, /^show is one of all, changes, refused, failed, /);
    }
});

test('nothing secret is in a history: no token, no value of an env, no password, no body; its files are the owner\'s alone', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['terminals', 'files'], folders: ['~/notes']});
    await call(running, 'POST', '/api/v1/remotes/vps1/terminals', {name: 'work', cwd: '~/notes', env: {API_KEY: 'hunter2'}}, made.token);
    await call(running, 'POST', '/api/v1/remotes/vps1/fs/upload?dir=~%2Fnotes&name=a.txt&access_token=hunter2', 'the text hunter2', made.token);
    const [upload, terminal] = (await uses_read(running, made)).rows;
    assert.deepStrictEqual(terminal.asked, {name: 'work', env: ['API_KEY'], cwd: '~/notes'});
    assert.deepStrictEqual([upload.path, upload.did, upload.what, upload.asked], ['/api/v1/remotes/vps1/fs/upload?dir=~%2Fnotes&name=a.txt&access_token=***', 'write file', '~/notes/a.txt', null]);

    await token_uses_flush(running.app, made.item.id, true);
    const dir = token_uses_dir(running.app, made.item.id);
    assert.deepStrictEqual([path.dirname(dir), dir].map(v => fs.statSync(v).mode & 0o777), [0o700, 0o700]);
    const names = fs.readdirSync(dir);
    assert.deepStrictEqual(names.map(v => v.replace(/^\d{8}_\d{6}_\d{3}\./, '<time>.')).sort(), ['<time>.jsonl', 'counts.json']);
    for (const name of names) {
        assert.strictEqual(fs.statSync(path.join(dir, name)).mode & 0o777, 0o600, name);
        const text = fs.readFileSync(path.join(dir, name), 'utf8');
        assert.deepStrictEqual(['hunter2', made.token].filter(v => text.includes(v)), [], name);
    }

    // Field by field: the names of what may be a secret stay, for the rest a length is a limit
    assert.deepStrictEqual(token_use_asked('POST', '/api/v1/remotes/vps1/terminals', JSON.stringify({name: 'x'.repeat(1001), env: 'KEY=hunter2'})), {name: `${'x'.repeat(1000)}…`, env: '***'});
    assert.deepStrictEqual(token_use_asked('PUT', '/api/v1/forwards', JSON.stringify({forwards: Array(400).fill({label: 'the database'})})), {forwards: '10001 characters of JSON, too long to keep'});
    assert.deepStrictEqual(token_use_asked('PUT', '/api/v1/forwards', JSON.stringify({forwards: [{label: 'db', to: {port: 5432, password: 'hunter2'}}, null, 5]})), {forwards: [{label: 'db', to: {port: 5432, password: '***'}}, null, 5]});
    for (const text of ['', 'null', '[]', '"a"', 'no JSON', '{"other": 1}']) {
        assert.strictEqual(token_use_asked('POST', '/api/v1/remotes/vps1/fs/mkdir', text), null, text);
    }
    assert.strictEqual(token_use_path('/api/v1/remotes/vps1/fs?path=/srv&PassWord=a&my_token=b&x', true), '/api/v1/remotes/vps1/fs?path=/srv&PassWord=***&my_token=***&x');
    assert.strictEqual(token_use_path('/api/v1/status?%74oken=a&api%5Fk%65y=b&&%E0%A4%A=c', true), '/api/v1/status?%74oken=***&api%5Fk%65y=***&&%E0%A4%A=c', 'however the name is written');
    assert.strictEqual(token_use_path('/api/v1/other?path=/srv&x', false), '/api/v1/other?path=***&x');
    assert.strictEqual(token_use_path(`/api/v1/remotes/vps1/fs?path=${'x'.repeat(5000)}`, true).length, 2000);
});

test('the same command again and again is one row with how many times; each can be asked for on its own', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['status', 'files', 'apps'], folders: ['~/a', '~/b']});

    // A program that polls two things in turn, with one change on the way
    for (let i = 0; i < 6; i++) {
        await call(running, 'GET', '/api/v1/status', null, made.token);
        await call(running, 'GET', '/api/v1/apps', null, made.token);
        if (i === 2) {
            await call(running, 'POST', '/api/v1/remotes/vps1/fs/mkdir', {path: '~/a'}, made.token);
            await call(running, 'POST', '/api/v1/remotes/vps1/fs/mkdir', {path: '~/b'}, made.token);
        }
    }
    const folded = await uses_read(running, made);
    assert.deepStrictEqual(folded.rows.map(v => [v.did, v.what, v.times]), [['list apps', '', 6], ['read status', '', 6], ['create folder', '~/b', 1], ['create folder', '~/a', 1]]);
    const each = await uses_read(running, made, 'each=1');
    assert.deepStrictEqual([each.rows.length, each.rows.every(v => v.times === 1)], [14, true]);
    assert.deepStrictEqual([folded.rows[1].at, folded.rows[1].since], [each.rows[1].at, each.rows[13].at], 'from the first of them to the last');

    // By what they did, and by words found anywhere in them
    assert.deepStrictEqual((await uses_read(running, made, 'show=changes')).rows.map(v => v.what), ['~/b', '~/a']);
    assert.deepStrictEqual((await uses_read(running, made, 'show=failed&find=FOLDER%20~%2Fa')).rows.map(v => v.what), ['~/a']);
    assert.deepStrictEqual((await uses_read(running, made, 'show=refused')).rows, []);
    assert.deepStrictEqual((await uses_read(running, made, 'find=nothing%20has%20this')).rows, []);

    // However few rows an answer has, the page puts together the ones a longer answer has
    const token_uses_joined = (await import('../src/main/public/token_uses_joined.js')).default;
    for (const limit of [1, 2, 3]) {
        let rows = [];
        let on = '';
        while (on !== null) {
            const page = await uses_read(running, made, `limit=${limit}${on}`);
            rows = token_uses_joined(rows, page.rows);
            on = (page.before === null) ? null : `&before=${page.before}`;
        }
        assert.deepStrictEqual(rows, folded.rows, `${limit} at a time`);
    }

    // Page after page, and between two times: every one of them once
    let next = '';

    const seen = [];
    while (next !== null) {
        const page = await uses_read(running, made, `each=1&limit=4${next}`);
        seen.push(...page.rows.map(v => v.id));
        next = (page.before === null) ? null : `&before=${page.before}`;
    }
    assert.deepStrictEqual(seen, each.rows.map(v => v.id));
    const [from, to] = [Date.parse(each.rows[9].at), Date.parse(each.rows[3].at)];
    const between = (await uses_read(running, made, `each=1&from=${from}&to=${to}`)).rows.map(v => v.id);
    assert.deepStrictEqual(between, each.rows.filter(v => (Date.parse(v.at) >= from) && (Date.parse(v.at) < to)).map(v => v.id));
    assert.deepStrictEqual((await uses_read(running, made, 'limit=0')).rows, []);
});

test('the same command of two days is a row in each, by the days of whoever reads', async function (t) {
    const state_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-token-uses-'));
    t.after(() => fs.rmSync(state_dir, {recursive: true, force: true}));
    const app = app_from_config(config_from_json({control: {host: 'serviceman.localhost', port: 0}, services: []}, __dirname));
    app.state_dir = state_dir;

    // Every five minutes, from 20:00 to 02:00 in UTC
    for (let i = 0; i < 72; i++) {
        const at = Date.parse('2026-12-21T20:00:00.000Z') + i*5*60*1000;
        token_use_add(app, 'a1', {id: `${token_use_time_from_ms(at)}_0000`, at: new Date(at).toISOString(), method: 'GET', path: '/api/v1/status', status: 200, ms: 5});
    }
    async function rows_of(tz) {
        const {rows} = await token_uses_read(app, 'a1', {before: null, from_ms: null, to_ms: null, show: 'all', find: '', each: false, tz, limit: 50});
        return rows.map(v => `${v.times} from ${v.since.slice(5, 16)} to ${v.at.slice(5, 16)}`);
    }
    assert.deepStrictEqual(await rows_of('UTC'), ['24 from 12-22T00:00 to 12-22T01:55', '48 from 12-21T20:00 to 12-21T23:55']);
    assert.deepStrictEqual(await rows_of('Europe/Athens'), ['48 from 12-21T22:00 to 12-22T01:55', '24 from 12-21T20:00 to 12-21T21:55'], 'midnight there is 22:00 in UTC');
    assert.deepStrictEqual(await rows_of('America/New_York'), ['72 from 12-21T20:00 to 12-22T01:55'], 'one day there');

    // One of ten minutes later at most is the same going on; past that it is a new row, in the
    // next answer too
    const {rows} = await token_uses_read(app, 'a1', {before: null, from_ms: null, to_ms: null, show: 'all', find: '', each: false, tz: 'UTC', limit: 50});
    assert.deepStrictEqual(rows.map(v => new Date(v.same.from_ms).toISOString()), ['2026-12-22T00:00:00.000Z', '2026-12-21T19:50:00.000Z']);
    const token_uses_joined = (await import('../src/main/public/token_uses_joined.js')).default;
    const [row] = rows.slice(-1);
    const later = [['2026-12-21T19:50:00.000Z', row.same.key], ['2026-12-21T19:49:59.999Z', row.same.key], ['2026-12-21T19:50:00.000Z', 'another']].map(v => token_uses_joined([row], [Object.assign({}, row, {id: 'b', at: v[0], since: v[0], times: 2, same: {key: v[1], from_ms: 0}})]));
    assert.deepStrictEqual(later.map(v => v.map(vv => vv.times)), [[50], [48, 2], [48, 2]]);
    assert.deepStrictEqual([later[0][0].id, later[0][0].at, later[0][0].since], [row.id, row.at, '2026-12-21T19:50:00.000Z'], 'the newest of them says what it is');

    // On the days the clocks are changed as well: 23 hours, then 25
    const begins = [['2026-03-29T00:30:00Z', 'Europe/Athens'], ['2026-03-29T12:00:00.5Z', 'Europe/Athens'], ['2026-10-25T00:30:00Z', 'Europe/Athens'], ['2026-10-25T12:00:00Z', 'Europe/Athens'], ['2026-12-22T18:29:59Z', 'Asia/Kolkata']];
    assert.deepStrictEqual(begins.map(v => new Date(day_begin_ms(Date.parse(v[0]), v[1])).toISOString()), ['2026-03-28T22:00:00.000Z', '2026-03-28T22:00:00.000Z', '2026-10-24T21:00:00.000Z', '2026-10-24T21:00:00.000Z', '2026-12-21T18:30:00.000Z']);
});

test('what a token holds open is in its history while it lasts, and says why it was cut; revoked, its history stays to be read', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['forwards']});
    const held = await body_held(running, made.token);
    await wait_until(async () => (await uses_read(running, made)).rows.length === 1);
    const [open] = (await uses_read(running, made)).rows;
    assert.deepStrictEqual([open.did, open.outcome, open.open, open.status], ['write forwards', 'open', true, null]);
    assert.ok(open.ms >= 1000, 'it is a use that lasts');

    // Two answers may come within one millisecond: the second is asked for once the clock moved on
    await wait_until(async () => (Date.now() > (Date.parse(open.at) + open.ms)));
    const again = JSON.parse((await call(running, 'GET', `/api/v1/tokens/${made.item.id}/uses/${open.id}`, null, running.owner)).body).use;
    assert.ok((again.outcome === 'open') && (again.ms > open.ms), 'told as it is now');

    assert.strictEqual((await call(running, 'DELETE', `/api/v1/tokens/${made.item.id}`, null, running.owner)).status, 200);
    await held.closed;
    await wait_until(async () => (await uses_read(running, made)).rows[0].outcome !== 'open');
    const {rows} = await uses_read(running, made);
    assert.deepStrictEqual(rows.map(v => [v.id, v.outcome, v.cut, v.open]), [[open.id, 'failed', 'token revoked', null]]);

    // The list has it apart, as it was, for as long as its history is kept
    const listed = JSON.parse((await call(running, 'GET', '/api/v1/tokens', null, running.owner)).body);
    assert.deepStrictEqual([listed.tokens, listed.revoked.map(v => [v.id, v.label, v.rights, v.sha256])], [[], [[made.item.id, 'the notes agent', ['forwards'], undefined]]]);
    assert.ok(Date.parse(listed.revoked[0].revoked_at) > Date.parse(rows[0].at));
    const file = path.join(token_uses_dir(running.app, made.item.id), 'token.json');
    assert.deepStrictEqual([fs.statSync(file).mode & 0o777, fs.readFileSync(file, 'utf8').includes('sha256')], [0o600, false]);
    await token_uses_sweep(running.app);
    assert.strictEqual((await uses_read(running, made)).rows.length, 1, 'kept');
    const long_ago = new Date(Date.now() - 91*24*3600*1000).toISOString();
    fs.writeFileSync(file, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(file, 'utf8')), {revoked_at: long_ago})));
    const recordings = token_terminals_dir(running.app, made.item.id);
    fs.mkdirSync(recordings, {recursive: true});
    fs.writeFileSync(path.join(recordings, 'commands.log'), 'a line\n');
    const {times_by_file} = token_terminals_of(running.app);
    for (const dir of [recordings, `${recordings}0`]) {
        times_by_file.set(path.join(dir, 'a.cast.gz'), {bytes: 1, times: {to_ms: 0, waits: []}});
    }
    await token_uses_sweep(running.app);
    assert.deepStrictEqual([path.dirname(file), recordings].map(v => fs.existsSync(v)), [false, false], 'the recordings of its terminals go with it');
    assert.deepStrictEqual(Array.from(times_by_file.keys()), [path.join(`${recordings}0`, 'a.cast.gz')], 'and what is held of them, no other token\'s');
    assert.strictEqual((await call(running, 'GET', `/api/v1/tokens/${made.item.id}/uses`, null, running.owner)).status, 404);

    // One revoked before anybody used it leaves nothing
    const unused = await token_make(running, {label: 'never used', remotes: ['vps1'], rights: ['status']});
    await call(running, 'DELETE', `/api/v1/tokens/${unused.item.id}`, null, running.owner);
    assert.deepStrictEqual(JSON.parse((await call(running, 'GET', '/api/v1/tokens', null, running.owner)).body).revoked, []);
});

test('a terminal joined with a token is in its history with how long it was held; one it may not join too, and why', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['terminals']});
    assert.match(await shell_answer(running, made.token, '/api/v1/shell?remote=vps1&term=work'), /^HTTP\/1.1 101/);
    assert.strictEqual(await shell_answer(running, made.token, '/api/v1/shell?remote=vps2&term=work'), '');
    assert.strictEqual(await shell_answer(running, made.token, '/api/v1/streams/s_nope'), '');
    await wait_until(async () => (await uses_read(running, made)).rows.length === 3);
    const {counts, rows} = await uses_read(running, made);
    assert.deepStrictEqual(rows.map(v => [v.did, v.what, v.remote, v.upgrade, v.status, v.outcome]), [
        ['join terminal', '', null, 'websocket', null, 'refused'],
        ['join terminal', 'work', 'vps2', 'websocket', null, 'refused'],
        // vps1 is away here, so the terminal says so and is over
        ['join terminal', 'work', 'vps1', 'websocket', 101, 'failed'],
    ]);
    assert.deepStrictEqual(rows.map(v => v.error), ['no such stream: joined already, or gone a minute after it was made', 'the token "the notes agent" may not see vps2', 'vps1 is offline']);
    assert.ok(rows[2].out > 0, 'what it was shown is counted');
    assert.strictEqual(Object.values(counts.hours).reduce((sum, v) => sum + v.changes, 0), 3, 'a shell is no read');
});

test('a token\'s history and when it was last used outlive serviceman; what was open as it stopped, or went down, says so', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['status', 'forwards']});
    await call(running, 'GET', '/api/v1/status', null, made.token);
    const held = await body_held(running, made.token);
    await wait_until(async () => (await uses_read(running, made)).rows.length === 2);
    const used_at = (await uses_read(running, made)).rows[0].at;

    // Gone down without a word: a new one on the same folder, nothing said by the old
    const down = await serviceman_start(t, running.app.state_dir);
    const listed = JSON.parse((await call(down, 'GET', '/api/v1/tokens', null, down.owner)).body);
    assert.strictEqual(listed.tokens[0].used_at.slice(0, 16), used_at.slice(0, 16), 'the page goes on saying when');
    assert.deepStrictEqual((await uses_read(down, made)).rows.map(v => [v.did, v.outcome, v.cut]), [['write forwards', 'failed', 'serviceman stopped'], ['read status', 'ok', null]]);

    // Stopped as it should be: what was going on is ended first
    await token_uses_close(running.app);
    const next = await serviceman_start(t, running.app.state_dir);
    assert.deepStrictEqual((await uses_read(next, made)).rows.map(v => [v.did, v.outcome, v.cut]), [['write forwards', 'failed', 'serviceman stopped'], ['read status', 'ok', null]]);
    assert.strictEqual(JSON.parse((await call(next, 'GET', '/api/v1/tokens', null, next.owner)).body).tokens[0].used_at, used_at);
    held.leave();

    // A new value was never used, whatever the old one was
    const rotated = JSON.parse((await call(next, 'POST', `/api/v1/tokens/${made.item.id}/rotate`, null, next.owner)).body);
    assert.strictEqual(rotated.item.used_at, null);

    // Used in the very millisecond it was made is used
    token_uses_of(next.app, made.item.id).counts.used_at = rotated.item.rotated_at;
    assert.strictEqual(JSON.parse((await call(next, 'GET', '/api/v1/tokens', null, next.owner)).body).tokens[0].used_at, rotated.item.rotated_at);
    token_uses_of(next.app, made.item.id).counts.used_at = used_at;
    await call(next, 'GET', '/api/v1/status', null, rotated.token);
    assert.notStrictEqual(JSON.parse((await call(next, 'GET', '/api/v1/tokens', null, next.owner)).body).tokens[0].used_at, null);
});

test('a history on a disk that takes no more costs nobody their request, and the log says so', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['status']});

    // A file where the folder of the histories goes: nothing can be written under it
    fs.writeFileSync(path.join(running.app.state_dir, 'token_uses'), '');
    for (let i = 0; i < 3; i++) {
        assert.strictEqual((await call(running, 'GET', '/api/v1/status', null, made.token)).status, 200);
        await token_uses_flush(running.app, made.item.id, true);
    }
    const said = running.app.log_lines.filter(v => v.includes('[token_uses_error]'));
    assert.strictEqual(said.length, 1, 'once, not at every request');
    assert.match(said[0], new RegExp(`token=${made.item.id} lines=1 reason="ENOTDIR`));

    // Nor is a token harder to revoke for it
    assert.strictEqual((await call(running, 'DELETE', `/api/v1/tokens/${made.item.id}`, null, running.owner)).status, 200);
    assert.strictEqual((await call(running, 'GET', '/api/v1/status', null, made.token)).status, 401);
});

test('its files: plain lines, a full one packed for zcat to read, both ends of a long use in one, the oldest gone when there is no more room', async function (t) {
    let n = 0;

    const state_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-token-uses-'));
    t.after(() => fs.rmSync(state_dir, {recursive: true, force: true}));
    const app = app_from_config(config_from_json({control: {host: 'serviceman.localhost', port: 0}, services: []}, __dirname));
    app.state_dir = state_dir;
    const dir = token_uses_dir(app, 'a1');
    const time0 = Date.now() - 60*60*1000;
    function use_add(more) {
        n += 1;
        const at = time0 + n*100;
        const use = Object.assign({id: `${token_use_time_from_ms(at)}_${n.toString(36).padStart(4, '0')}`, at: new Date(at).toISOString(), method: 'GET', path: `/api/v1/remotes/vps1/fs?path=/srv/${n}`, status: 200, ms: 5, agent: 'x'.repeat(200)}, more);
        token_use_add(app, 'a1', use);
        return use;
    }

    // As the time a file is begun is now, and the uses here are of an hour ago
    function begins_then() {
        const uses = token_uses_of(app, 'a1');
        uses.begins = (uses.begins === null) ? null : token_use_time_from_ms(time0 + (n + 1)*100);
    }

    const long = use_add({open: true, status: null, ms: 1000});
    while (fs.existsSync(dir) === false || (fs.readdirSync(dir).filter(v => v.endsWith('.gz')).length < 2)) {
        for (let i = 0; i < 3000; i++) {
            use_add({});
        }
        await token_uses_flush(app, 'a1');
        begins_then();
        assert.ok(n < 60000, 'a file is full at some time');
    }
    const files = fs.readdirSync(dir).filter(v => v !== 'counts.json').sort();
    assert.deepStrictEqual(files.map(v => v.replace(/^\d{8}_\d{6}_\d{3}\./, '')), ['jsonl.gz', 'jsonl.gz', 'jsonl']);

    // The long one ends now: its line goes in the file it began in, packed since
    token_use_add(app, 'a1', Object.assign({}, long, {open: undefined, status: 200, ms: 3600*1000}));
    await token_uses_flush(app, 'a1');
    const packed = child_process.execFileSync('zcat', [path.join(dir, files[0])], {maxBuffer: 64*1024*1024}).toString('utf8').trim().split('\n');
    assert.deepStrictEqual([packed[0], packed[packed.length - 1]].map(v => JSON.parse(v).id), [long.id, long.id]);
    const ask = {before: null, from_ms: null, to_ms: null, show: 'all', find: '', each: true, tz: 'UTC', limit: 200};
    const [first] = (await token_uses_read(app, 'a1', Object.assign({}, ask, {to_ms: time0 + 150}))).rows;
    assert.deepStrictEqual([first.id, first.outcome, first.ms], [long.id, 'ok', 3600*1000]);

    // Read to its end, across the files, every use is there once
    let page = {before: null};

    const seen = new Set();
    while ((page.rows === undefined) || (page.before !== null)) {
        page = await token_uses_read(app, 'a1', Object.assign({}, ask, {before: page.before}));
        for (const row of page.rows) {
            seen.add(row.id);
        }
    }
    assert.strictEqual(seen.size, n);

    // A line cut short by a full disk costs itself alone, not the one written after it
    const newest = path.join(dir, files[2]);
    fs.appendFileSync(newest, '{"id":"20260102_030405_123_0000","at":"2026-01-02T03:0');
    const after = use_add({path: '/api/v1/status'});
    await token_uses_flush(app, 'a1');
    assert.strictEqual((await token_uses_read(app, 'a1', Object.assign({}, ask, {limit: 1}))).rows[0].id, after.id);

    // No more room: the oldest goes
    token_uses_of(app, 'a1').files[0].bytes = 256*1024*1024;
    use_add({});
    await token_uses_flush(app, 'a1');
    assert.deepStrictEqual(fs.readdirSync(dir).filter(v => v !== 'counts.json').sort(), files.slice(1));

    // A file somebody took away by hand takes its own uses with it: the others are read as before
    const [packed_ids, newest_ids] = [files[1], files[2]].map(v => ids_in(path.join(dir, v)));
    fs.rmSync(path.join(dir, files[1]));
    assert.deepStrictEqual((await token_uses_read(app, 'a1', Object.assign({}, ask, {limit: 1}))).rows.map(v => v.id), [newest_ids[newest_ids.length - 1]]);
    assert.deepStrictEqual(await token_uses_read(app, 'a1', Object.assign({}, ask, {before: newest_ids[0]})), {rows: [], before: null, looked_ms: null});
    assert.strictEqual(await token_use_read(app, 'a1', packed_ids[0]), null);
});

test('the counts are written whole a minute after the last time at the soonest, an hour a line, and asked for from an hour on', async function (t) {
    const running = await serviceman_start(t);
    const made = await token_make(running, {label: 'the notes agent', remotes: ['vps1'], rights: ['status']});
    const file = path.join(token_uses_dir(running.app, made.item.id), 'counts.json');
    const uses = token_uses_of(running.app, made.item.id);

    // Hours of the day before: those of over 400 days ago are not written any more
    const day = new Date(Date.now() - 24*3600*1000).toISOString().slice(0, 10);
    uses.counts.hours = {[`${day}T03`]: {uses: 1, changes: 0, refused: 0, failed: 0, in: 0, out: 5}, [`${day}T04`]: {uses: 2, changes: 0, refused: 0, failed: 0, in: 0, out: 6}};
    async function used() {
        await call(running, 'GET', '/api/v1/status', null, made.token);
        await token_uses_flush(running.app, made.item.id);
        return JSON.parse(fs.readFileSync(file)).used_at;
    }

    const at = await used();
    assert.deepStrictEqual(fs.readFileSync(file, 'utf8').split('\n').slice(0, 3), [`{"used_at": "${at}", "hours": {`, `"${day}T03": {"uses":1,"changes":0,"refused":0,"failed":0,"in":0,"out":5},`, `"${day}T04": {"uses":2,"changes":0,"refused":0,"failed":0,"in":0,"out":6},`]);
    assert.strictEqual(await used(), at, 'as they were');
    uses.counts_at = Date.now() - 50*1000;
    assert.strictEqual(await used(), at, 'and are still');
    uses.counts_at = Date.now() - 60*1000;
    assert.strictEqual(await used(), uses.counts.used_at);

    const all = Object.keys((await uses_read(running, made, 'limit=0')).counts.hours);
    assert.deepStrictEqual(all.slice(0, 2), [`${day}T03`, `${day}T04`]);
    const from_ms = Date.parse(`${day}T04:30:00Z`);
    const {counts} = await uses_read(running, made, `limit=0&hours_from=${from_ms}`);
    assert.deepStrictEqual([Object.keys(counts.hours), counts.used_at], [all.slice(1), uses.counts.used_at]);
});

test('how a use went: a path outside the token\'s folders is a refusal, though a remote says it', function () {
    let outside = '';
    try {
        agent_fs_path('/etc/shadow', ['~/notes']);
    }
    catch (error) {
        outside = `vps1: ${error.message}`;
    }
    assert.match(outside, /EACCES/);
    assert.deepStrictEqual([
        {status: 502, error: outside},
        {status: 403, error: 'the token "a" may not see vps2'},
        {refused: true, error: 'no such stream'},
        {status: 502, error: 'remote vps1: EACCES: permission denied, open \'/srv/a\''},
        {status: 409, error: 'vps1 is offline'},
        {status: 101, error: 'vps1 is offline'},
        {cut: 'the caller left'},
        {status: 200, open: true},
        {status: 200, cut: 'the caller left'},
        {status: 304},
    ].map(token_use_outcome), ['refused', 'refused', 'refused', 'failed', 'failed', 'failed', 'failed', 'open', 'ok', 'ok']);
});

// A right added later, in serviceman or in a module, whose requests the history could not say
test('every request a token may be given has words of its own in the history', function () {
    const asked = [
        {method: 'GET', path: '/api/v1/status'},
        {method: 'GET', path: '/api/v1/remotes/vps1/metrics'},
        {method: 'GET', path: '/api/v1/remotes/vps1/uptime'},
        {method: 'GET', path: '/api/v1/remotes/vps1/ports'},
        {method: 'PUT', path: '/api/v1/services/notes/zip'},
        {method: 'PUT', path: '/api/v1/apps/notes'},
        {method: 'PUT', path: '/api/v1/apps/notes/socket'},
        {method: 'PUT', path: '/api/v1/apps/notes/folder'},
        {method: 'PATCH', path: '/api/v1/apps/notes'},
        {method: 'DELETE', path: '/api/v1/apps/notes'},
        {method: 'POST', path: '/api/v1/services/notes/start'},
        {method: 'POST', path: '/api/v1/services/notes/stop'},
        {method: 'GET', path: '/api/v1/apps'},
        {method: 'GET', path: '/api/v1/forwards'},
        {method: 'PUT', path: '/api/v1/forwards'},
    ];
    for (const mount of module_mount_of.MODULE_MOUNTS) {
        const base = mount.base.replace(/<\w+>/g, 'x');
        for (const kind of mount.manifest.kinds) {
            const at = (kind.kind === '') ? base : `${base}/${kind.kind}`;
            if ((kind.read !== undefined) && (kind.read.right !== undefined)) {
                asked.push({method: 'GET', path: at});
            }
            for (const command of kind.commands.filter(v => (v.right !== undefined))) {
                const item = (command.on === 'item') ? `/${kind.example}` : '';
                asked.push({method: 'POST', path: (command.command === 'create') ? at : `${at}${item}/${command.command}`});
            }
        }
        for (const door of mount.manifest.doors.filter(v => (v.right !== undefined))) {
            // Its pattern as addresses: ^/upload/(finish|cancel)$ is two of them
            const tail = door.re.replace(/^\^|\$$/g, '').replace('.*', 'srv/a.txt');
            const words = /\((\w+)\|(\w+)\)/.exec(tail);
            for (const word of (words === null) ? [''] : [words[1], words[2]]) {
                asked.push(...door.methods.map(v => ({method: v, path: `${base}${(words === null) ? tail : tail.replace(words[0], word)}`})));
            }
        }
    }
    const rights = asked.map(v => control_route_right(v.method, v.path));
    assert.deepStrictEqual(asked.filter((v, i) => (rights[i] === null)), [], 'each is one a token may be given');
    assert.deepStrictEqual(control_route_right.RIGHTS.filter(v => (rights.some(vv => ((vv.right === v) || (vv.fenced === v))) === false)), [], 'and every right is among them');
    assert.deepStrictEqual(asked.filter(v => (token_use_said(v).did === null)), []);

    // And the thing it was done to, from its address or from what was asked
    const said = [
        {method: 'GET', path: '/api/v1/remotes/vps1/fs'},
        {method: 'GET', path: '/api/v1/remotes/vps1/fs?path=%2Fsrv&tree=1'},
        {method: 'HEAD', path: '/api/v1/remotes/vps1/fs/file/srv/a%20b.txt'},
        {method: 'GET', path: '/api/v1/remotes/vps1/fs/tar?dir=~%2Fnotes&names=a.txt&names=b.txt'},
        {method: 'POST', path: '/api/v1/remotes/vps1/fs/rename', asked: {from: '~/a', to: '~/b'}},
        {method: 'POST', path: '/api/v1/remotes/vps1/fs/upload/part?dir=~%2Fnotes%2F&name=film.mp4&offset=0'},
        {method: 'GET', path: '/api/v1/remotes/vps1/disks/usage?path=%2Fvar'},
        {method: 'POST', path: '/api/v1/remotes/vps1/terminals', asked: {name: 'work'}},
        {method: 'POST', path: '/api/v1/remotes/vps1/terminals'},
        {method: 'POST', path: '/api/v1/remotes/vps1/terminals/work/signal', asked: {signal: 'SIGINT'}},
        {method: 'PUT', path: '/api/v1/forwards', asked: {forwards: [{label: 'db'}, null, {label: 'web'}, {}]}},
        {method: 'PUT', path: '/api/v1/forwards', asked: {forwards: []}},
        {method: 'PUT', path: '/api/v1/forwards', asked: {forwards: 'too long to keep'}},
        {method: 'PUT', path: '/api/v1/apps/notes'},
        {method: 'PUT', path: '/api/v1/apps/notes/folder?remote=vps1&image=node%3A26-alpine'},
        {method: 'PUT', path: '/api/v1/apps/notes/folder'},
        {method: 'PUT', path: '/api/v1/apps/pad/folder?remote=vps1&image=node%3A26-alpine&env_of=notes'},
        {method: 'PUT', path: '/api/v1/apps/pad/env'},
        {method: 'PUT', path: '/api/v1/apps/pad/env?of=notes'},
        {method: 'PATCH', path: '/api/v1/apps/notes', asked: token_use_asked('PATCH', '/api/v1/apps/notes', '{"name": "pad", "title": "My pad"}')},
        {method: 'PATCH', path: '/api/v1/apps/notes', asked: {title: 'My pad'}},
        {method: 'PATCH', path: '/api/v1/apps/notes'},
        {method: 'DELETE', path: '/api/v1/apps/notes'},
        {method: 'POST', path: '/api/v1/services/notes/stop'},
        {method: 'GET', path: '/api/v1/remotes/vps1/fs/file/%E0%A4%A'},
        {method: 'GET', path: '/api/v1/config'},
    ].map(token_use_said);
    assert.deepStrictEqual(said.map(v => [v.did, v.what].join(' ').trim()), [
        'list folder ~',
        'list tree /srv',
        'read file /srv/a b.txt',
        'download tar ~/notes: a.txt, b.txt',
        'rename ~/a → ~/b',
        'write part ~/notes/film.mp4',
        'disk usage /var',
        'create terminal work',
        'create terminal',
        'signal terminal work, SIGINT',
        'write forwards db, web',
        'write forwards none',
        'write forwards',
        'upload app notes',
        'deploy app notes on vps1',
        'deploy app notes',
        'deploy app pad on vps1, env of notes',
        'set env pad',
        'set env pad, env of notes',
        'rename app notes → pad',
        'rename app notes, title My pad',
        'rename app notes',
        'remove app notes',
        'stop app notes',
        'read file /%E0%A4%A',
        '',
    ]);
});

// A serviceman on a state dir of its own, or on one another left, as after a restart
async function serviceman_start(t, state_dir = null)
{
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token: TOKEN}, {name: 'vps2', token: TOKEN2}],
        services: [],
    }, __dirname));
    app.state_dir = (state_dir === null) ? fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-token-uses-')) : state_dir;
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        fs.rmSync(app.state_dir, {recursive: true, force: true});
    });
    return {app, port: servers.control.address().port, owner: fetch_host.OWNER_TOKEN};
}

async function token_make(running, body)
{
    const answer = await call(running, 'POST', '/api/v1/tokens', body, running.owner);
    assert.strictEqual(answer.status, 200, answer.body);
    return JSON.parse(answer.body);
}

// The ids a file of a history holds, in the order they were written
function ids_in(file)
{
    const text = child_process.execFileSync('zcat', ['-f', file], {maxBuffer: 64*1024*1024}).toString('utf8');
    return Array.from(text.matchAll(/"id":"([^"]+)","at":"[^"]+Z"/g), v => v[1]);
}

async function uses_read(running, made, query = '')
{
    const answer = await call(running, 'GET', `/api/v1/tokens/${made.item.id}/uses?${query}`, null, running.owner);
    assert.strictEqual(answer.status, 200, answer.body);
    return JSON.parse(answer.body);
}

function call(running, method, asked, body, token, headers)
{
    const text = (body === null) ? undefined : (typeof body === 'string') ? body : JSON.stringify(body);
    return fetch_host({port: running.port, method, path: asked, token, headers, body: text});
}

// A PUT of the forwards whose body never comes to its end; `closed` once serviceman hangs up
async function body_held(running, token)
{
    const socket = net.connect(running.port, '127.0.0.1');
    socket.on('error', () => null);
    const closed = new Promise(v => socket.on('close', v));
    socket.write(`PUT /api/v1/forwards HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${token}\r\nContent-Length: 100\r\n\r\n{"for`);
    await wait_until(async () => (running.app.control_token_live.size === 1));
    return {closed, leave: () => socket.destroy()};
}

// What the shell's door says first, '' when it hangs up without a word; held until it is over
function shell_answer(running, token, asked)
{
    return new Promise(function (resolve) {
        let said = '';

        const socket = net.connect(running.port, '127.0.0.1');
        socket.write(`GET ${asked} HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nAuthorization: Bearer ${token}\r\n\r\n`);
        socket.on('data', function (chunk) {
            said += chunk.toString('latin1');
            if (said.includes('not connected')) {
                socket.destroy();
            }
        });
        socket.on('error', () => null);
        socket.on('close', () => resolve(said.split('\r\n')[0]));
    });
}

async function wait_until(is_so)
{
    for (let i = 0; i < 200; i++) {
        if (await is_so()) {
            return;
        }
        await new Promise(v => setTimeout(v, 25));
    }
    throw new Error('it did not come to be so in 5 s');
}
