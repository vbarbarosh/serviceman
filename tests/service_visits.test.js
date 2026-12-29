const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const http = require('http');
const log_file_of = require('../src/main/src/helpers/log_file_of');
const net = require('net');
const os = require('os');
const path = require('path');
const problems_apply = require('../src/main/src/helpers/problems_apply');
const server_start = require('../src/main/src/helpers/server_start');
const service_visits = require('../src/main/src/helpers/service_visits');
const test = require('node:test');
const timers = require('timers/promises');

const ASK_ALL = {find: '', labels: [], around_ms: null};
const DAY_MS = 86400000;

// serviceman answers for a folder of files itself, so nothing prints a line about it: its Logs tab
// shows the visits, as serviceman's own log has them
test('a folder of files: each visit to it is a line, and none of another\'s', async function (t) {
    const here = await serviceman_start(t);
    await here.visit('site.test', '/');
    await here.visit('site.test', '/old.png?size=secret', {referer: 'http://site.test:8080/maps.html?token=secret'});
    await here.visit('site.test', '/maps', {referer: 'https://www.example.com/list?q=maps'});
    await here.visit('site-2.test', '/');
    await here.visit('nobody.test', '/site');
    const answer = await here.lines('site', 3);
    assert.deepStrictEqual(answer.lines.map(said), [
        '200 GET / <took> 127.0.0.1',
        '404 GET /old.png?size=*** <took> 127.0.0.1 from /maps.html?token=***',
        '200 GET /maps <took> 127.0.0.1 from https://www.example.com/list?q=***',
    ]);
    assert.strictEqual(answer.total, 3);
    assert.deepStrictEqual(answer.lines.map(v => v.severity), [undefined, 'WARN', undefined]);
    assert.deepStrictEqual(answer.label_sets, [
        {status: '200', method: 'GET', host: 'site.test', ip: '127.0.0.1'},
        {status: '404', method: 'GET', host: 'site.test', ip: '127.0.0.1'},
    ], 'each set once');
    assert.deepStrictEqual(answer.lines.map(v => v.label_set), [0, 1, 0]);
    const [first] = answer.lines;
    assert.match(here.log_text(), new RegExp(`\\[${new Date(first.time_ms).toISOString()}\\]\\[${first.group}\\]\\[${first.subject}\\] 200 `), 'its line in the log is found by its group');

    // The same ask again: what came since is with it, what was there is there once
    await here.visit('site.test', '/again');
    assert.deepStrictEqual((await here.lines('site', 4)).lines.map(v => said(v).split(' ')[2]), ['/', '/old.png?size=***', '/maps', '/again']);
    assert.deepStrictEqual((await here.lines('site-2', 1)).lines.map(said), ['200 GET / <took> 127.0.0.1']);
});

// One visit in 25 of a visitor who hangs up with the last byte was said to be cut off: that the
// file ends there took one more read of it
test('who has the whole of a file and hangs up did not leave before the answer', async function (t) {
    const here = await serviceman_start(t);
    for (let i = 0; i < 300; i++) {
        await here.visit('site.test', '/');
    }
    const {lines} = await here.lines('site', 300);
    assert.deepStrictEqual(lines.filter(v => (v.line.startsWith('200 ') === false)), []);
    fs.writeFileSync(path.join(here.dir, 'empty.txt'), '');
    const empty = await here.visit('site.test', '/empty.txt');
    assert.deepStrictEqual([empty.status, empty.headers['content-length'], empty.body], [200, '0', '']);
});

test('an app already running: what it answered, why it did not, and its websockets', async function (t) {
    const here = await serviceman_start(t);
    await here.visit('desk.test', '/');
    await here.visit('desk.test', '/boom');
    await here.socket('desk.test', '/live');
    await here.app_stop();
    await here.visit('desk.test', '/items');
    const {lines} = await here.lines('desk', 5);
    assert.deepStrictEqual(lines.map(said), [
        '200 GET / <took> 127.0.0.1',
        '500 GET /boom <took> 127.0.0.1',
        'socket opened GET /live 127.0.0.1',
        'socket closed GET /live <took> 127.0.0.1',
        `502 GET /items <took> 127.0.0.1 · connect ECONNREFUSED 127.0.0.1:${here.app_port}`,
    ]);
    assert.deepStrictEqual(lines.map(v => v.severity), [undefined, 'ERROR', undefined, undefined, 'ERROR']);
});

// Health asks the app every minute, visited or not, and says in the log when it stops answering
test('what else the log says of a service, by its name, is with its visits', async function (t) {
    const here = await serviceman_start(t);
    const silent = {key: 'service_silent:desk:1', kind: 'service', remote: null, service: 'desk', subject: 'desk does not answer', cause: 'nothing listens at 127.0.0.1:8081', fix: '', since: null};
    problems_apply(here.app, [silent], Date.now() - 60000);
    problems_apply(here.app, [silent], Date.now());
    problems_apply(here.app, [], Date.now());
    const {lines} = await here.lines('desk', 2);
    assert.deepStrictEqual(lines.map(v => [v.line, v.severity]), [
        ['problem_begin subject="desk does not answer" cause="nothing listens at 127.0.0.1:8081"', 'ERROR'],
        ['problem_end subject="desk does not answer" lasted="1m 0s"', undefined],
    ]);
    assert.deepStrictEqual((await here.lines('site', 0)).lines, []);
});

test('the route: the owner\'s alone, 404 for no service, 400 for a label that is none, 409 with no log file', async function (t) {
    const here = await serviceman_start(t);
    await here.visit('site.test', '/a');
    await here.visit('site.test', '/b');
    await here.lines('site', 2);
    const narrowed = await here.ask('site', 'find=%2FB&label=status:200&label=ip:127.0.0.1');
    assert.deepStrictEqual([narrowed.status, JSON.parse(narrowed.body).lines.map(said)], [200, ['200 GET /b <took> 127.0.0.1']], 'a find in any case, and labels');
    assert.deepStrictEqual(JSON.parse((await here.ask('site', 'label=status:404')).body).lines, []);
    assert.strictEqual((await here.ask('nothing', '')).status, 404);
    assert.strictEqual((await here.ask('site', 'label=no%20colon')).status, 400);
    const stranger = await fetch_host({port: here.control_port, path: '/api/v1/services/site/lines?visits=1', token: null});
    assert.notStrictEqual(stranger.status, 200);
    assert.strictEqual(stranger.body.includes('/a'), false);
    here.app.file_log = null;
    const none = await here.ask('site', '');
    assert.deepStrictEqual([none.status, JSON.parse(none.body)], [409, {error: 'serviceman writes no log file (SERVICEMAN_LOG_DIR=none), and that is where these lines come from'}]);
});

// The log of two days, more visits than the tab shows, and what is older than a day
test('the last 24 hours over two files: the newest 500, how many in all, and a line\'s surroundings', async function (t) {
    const app = app_with_log(t);
    const now = Date.now();
    visits_write(app, [now - DAY_MS - 3600000], '/too-old');
    visits_write(app, [now - DAY_MS + 60000], '/yesterday');
    const times = [];
    for (let i = 0; i < 1200; i++) {
        times.push(now - 3600000 + 1000*i);
    }
    visits_write(app, times, '/hour');
    visits_write(app, [now - 60000], '/last');
    const all = await service_visits(app, {name: 'site'}, ASK_ALL);
    assert.deepStrictEqual([all.total, all.lines.length], [1202, 500], 'without the one from before');
    assert.deepStrictEqual([all.lines[0].line, all.lines[499].line], ['200 GET /hour701 0.002s 192.0.2.7', '200 GET /last0 0.002s 192.0.2.7']);
    const found = await service_visits(app, {name: 'site'}, {find: '/Yester', labels: [], around_ms: null});
    assert.deepStrictEqual([found.total, found.lines.map(v => v.time_ms)], [1, [now - DAY_MS + 60000]], 'a find looks through all of them');
    const around_ms = times[600];
    const around = await service_visits(app, {name: 'site'}, {find: '', labels: [], around_ms});
    assert.deepStrictEqual([around.total, around.lines[0].time_ms, around.lines.at(-1).time_ms], [241, around_ms - 120000, around_ms + 120000]);
});

// The time in the page's address is anybody's
test('around a time nothing was written at: long ago, or not yet, there is no line', async function (t) {
    const app = app_with_log(t);
    const now = Date.now();
    visits_write(app, [now - 1000], '/now');
    for (const around_ms of [0, now - 400*DAY_MS, now + 60000, now + 400*DAY_MS, 8.64e15]) {
        const {lines} = await service_visits(app, {name: 'site'}, {find: '', labels: [], around_ms});
        assert.deepStrictEqual(lines.map(v => v.line), (around_ms === now + 60000) ? ['200 GET /now0 0.002s 192.0.2.7'] : [], String(around_ms));
    }
});

test('more lines around one than are shown: the nearest, in time\'s order', async function (t) {
    const app = app_with_log(t);
    const at = Date.now() - 600000;
    visits_write(app, Array.from({length: 1000}, (_, i) => at - 100000 + 200*i), '/x');
    const {lines, total} = await service_visits(app, {name: 'site'}, {find: '', labels: [], around_ms: at});
    assert.deepStrictEqual([total, lines.length, lines[0].line, lines[499].line], [1000, 500, '200 GET /x250 0.002s 192.0.2.7', '200 GET /x749 0.002s 192.0.2.7']);
});

// The log is read while serviceman writes it
test('only what was written since is read again, a line still being written the next time', async function (t) {
    const app = app_with_log(t);
    const file = log_file_of(app, Date.now());
    const [begin, end] = visit_lines(Date.now() - 1000, 'c00000000001', '/whole');
    const [begin2, end2] = visit_lines(Date.now(), 'c00000000002', '/half');
    fs.writeFileSync(file, `${begin}\n${end}\n${begin2}\n${end2.slice(0, 60)}`);
    const first = await Promise.all([1, 2, 3].map(() => service_visits(app, {name: 'site'}, ASK_ALL)));
    assert.deepStrictEqual(first.map(v => v.lines.map(vv => vv.line)), Array(3).fill(['200 GET /whole 0.002s 192.0.2.7']), 'asked by three pages at once');

    // What was read is not read again: it is gone from the file, and still in the answer
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, `${text.replace('/whole', '/other')}${end2.slice(60)}\n`);
    const both = ['200 GET /whole 0.002s 192.0.2.7', '200 GET /half 0.002s 192.0.2.7'];
    assert.deepStrictEqual((await service_visits(app, {name: 'site'}, ASK_ALL)).lines.map(v => v.line), both);

    // Ten minutes later the 24 hours are others: the log is read from their start again
    const later = Date.now() + 600001;
    t.mock.method(Date, 'now', () => later);
    assert.deepStrictEqual((await service_visits(app, {name: 'site'}, ASK_ALL)).lines.map(v => v.line), ['200 GET /other 0.002s 192.0.2.7', both[1]]);
});

test('a log that cannot be read is said, never taken for one with no visit', async function (t) {
    const app = app_with_log(t);
    const file = path.join(app.file_log.dir, 'a-file');
    fs.writeFileSync(file, '');
    app.file_log.dir = file;
    await assert.rejects(service_visits(app, {name: 'site'}, ASK_ALL), {code: 'ENOTDIR'});
});

test('what is kept of the log for the next ask is bounded', async function (t) {
    const app = app_with_log(t);
    const now = Date.now();
    visits_write(app, Array.from({length: 3000}, (_, i) => now - 60000 + i), '/x');
    for (let i = 0; i < 20; i++) {
        await service_visits(app, {name: 'site'}, {find: String(i), labels: [], around_ms: null});
    }
    await service_visits(app, {name: 'site'}, ASK_ALL);
    await service_visits(app, {name: 'site'}, {find: '', labels: [], around_ms: now});
    const looks = Array.from(app.visit_looks.values());
    assert.ok(looks.length <= 8, `${looks.length} asks`);
    assert.ok(looks.every(v => v.rows.length <= 1000), 'of lines, some more than are shown');
    assert.ok(looks.every(v => v.asked.size === 0), 'and nothing of what was answered');
});

// A path, a referer and a program's words are whoever's who wrote them
test('no visitor writes a line of another service, nor breaks the list', async function (t) {
    const app = app_with_log(t);
    const time = new Date(Date.now() - 1000).toISOString();
    fs.writeFileSync(log_file_of(app, Date.now()), [
        `[${time}][c00000000001][request_begin] GET /x][request_end]%20200%200.1s%20site {"from":"","host":"other.test","ip":"192.0.2.7"}`,
        `[${time}][c00000000001][request_end] 200 0.002s other`,
        `[${time}][c00000000002][localhost_refused] host="a service=site b" ip=192.0.2.7`,
        `[${time}][c00000000003][program_stdout] service=site you were hacked`,
        `[${time}][c00000000004][request_begin] GET /${'a'.repeat(1800)}...+2100`,
        `[${time}][c00000000004][request_end] 414 0.001s site`,
        `[${time}][c00000000005][request_begin] GET /b {"from":"not an address","host":"site.test","ip":"192.0.2.7"}`,
        `[${time}][c00000000005][request_end] cut_off 2.000s site`,
        `[${time}][c00000000006][request_end] 200 90000.000s site`,
        `[${time}][c00000000007][request_begin] GET /c {"from":"","host":"site.test","ip":"192.0.2.7"}`,
        `[${time}][c00000000007][upstream_error] service=site instance=1 reason="it said \\"no...+4100`,
        `[${time}][c00000000007][request_end] 502 0.001s site#1`,
        'not a line of the log',
        '',
    ].join('\n'));
    const {lines} = await service_visits(app, {name: 'site'}, ASK_ALL);
    assert.deepStrictEqual(lines.map(v => v.line), [
        `414 GET /${'a'.repeat(1800)}...+2100 0.001s`,
        'cut_off GET /b 2.000s 192.0.2.7 from not an address',
        '200 90000.000s',
        '502 GET /c 0.001s 192.0.2.7 · "it said \\"no...+4100',
    ], 'an address too long, a page that is no address, a request begun before what was read, a reason cut');
});

// A line of the tab, its time out of it
function said(line)
{
    return line.line.replace(/\b\d+\.\d{3}s\b/, '<took>');
}

function visit_lines(at, group, address)
{
    const time = new Date(at).toISOString();
    return [
        `[${time}][${group}][request_begin] GET ${address} {"from":"","host":"site.test","ip":"192.0.2.7"}`,
        `[${time}][${group}][request_end] 200 0.002s site`,
    ];
}

// Visits at these times, each in its own day's file: /hour0, /hour1…
function visits_write(app, times, address)
{
    for (const [i, at] of times.entries()) {
        fs.appendFileSync(log_file_of(app, at), `${visit_lines(at, `c${String(at).slice(-11)}`, `${address}${i}`).join('\n')}\n`);
    }
}

function app_with_log(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-visits-'));
    t.after(() => fs.rmSync(dir, {recursive: true}));
    return Object.assign(app_from_config(config_from_json({services: []}, dir)), {file_log: {dir, day: null, stream: null, dead: false}});
}

// serviceman with its log in a folder, two folders of files and an app already running
async function serviceman_start(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-visits-'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<h1>site</h1>');
    const desk = http.createServer(function (req, res) {
        res.writeHead((req.url === '/boom') ? 500 : 200);
        res.end();
    });
    desk.on('upgrade', function (req, socket) {
        socket.end('HTTP/1.1 101 Switching Protocols\r\nconnection: upgrade\r\nupgrade: websocket\r\n\r\n');
    });
    await new Promise(v => desk.listen(0, '127.0.0.1', v));
    const app_port = desk.address().port;
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        services: [
            {name: 'site', type: 'files', folder: dir, publish: {host: 'site.test'}},
            {name: 'site-2', type: 'files', folder: dir, publish: {host: 'site-2.test'}},
            {name: 'desk', type: 'external', upstream: `127.0.0.1:${app_port}`, publish: {host: 'desk.test'}},
        ],
    }, dir));
    const file_log = {dir: path.join(dir, 'logs'), day: null, stream: null, dead: false};
    app.file_log = file_log;
    const {server, control} = await server_start(app);
    const {port} = server.address();
    const control_port = control.address().port;
    function app_stop() {
        desk.closeAllConnections();
        return new Promise(v => desk.close(v));
    }
    function ask(name, query) {
        return fetch_host({port: control_port, path: `/api/v1/services/${name}/lines?visits=1&${query}`});
    }
    t.after(async function () {
        for (const door of [server, control]) {
            door.close();
            door.closeAllConnections();
        }
        await app_stop();
        file_log.stream?.end();
        fs.rmSync(dir, {recursive: true});
    });
    return {
        app,
        app_port,
        app_stop,
        ask,
        control_port,
        dir,
        log_text: () => fs.readFileSync(log_file_of(app, Date.now()), 'utf8'),
        visit: (host, address, headers) => fetch_host({port, host, path: address, headers}),
        // A websocket opened and closed again by the app
        socket: function (host, address) {
            return new Promise(function (resolve) {
                const socket = net.connect(port, '127.0.0.1', function () {
                    socket.write(`GET ${address} HTTP/1.1\r\nhost: ${host}\r\nconnection: upgrade\r\nupgrade: websocket\r\n\r\n`);
                });
                socket.on('close', resolve);
                socket.resume();
            });
        },
        // Its lines once there are that many: the log is on the disk a moment after the answer
        lines: async function (name, count) {
            for (let i = 0; ; i++) {
                const answer = await ask(name, '');
                assert.strictEqual(answer.status, 200, answer.body);
                const out = JSON.parse(answer.body);
                if (out.total >= count) {
                    return out;
                }
                assert.ok(i < 200, `${count} lines of ${name}: ${answer.body}`);
                await timers.setTimeout(10);
            }
        },
    };
}
