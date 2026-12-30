const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const instance_gone = require('../src/main/src/helpers/instance_gone');
const log_event = require('../src/main/src/helpers/log_event');
const log_file_of = require('../src/main/src/helpers/log_file_of');
const os = require('os');
const path = require('path');
const profile_from_db = require('../src/main/src/helpers/profile_from_db');
const server_start = require('../src/main/src/helpers/server_start');
const service_uptime_read = require('../src/main/src/helpers/service_uptime_read');
const serviceman_slept = require('../src/main/src/helpers/serviceman_slept');
const test = require('node:test');

const DAY_MS = 86400000;
const HOUR_MS = 3600000;
const SERVICES = [
    {name: 'crm', type: 'shell', command: 'bin/run', remote: 'laptop', publish: {host: 'crm.test', port: 8081}, policy: {stop_after_idle: '10m'}},
    {name: 'site', type: 'files', folder: '/tmp', publish: {host: 'site.test'}},
    {name: 'desk', type: 'external', upstream: '127.0.0.1:8099', publish: {host: 'desk.test'}},
];

test('a day that is over is read once, and today read on from where it was, a line still being written the next time', async function (t) {
    const app = app_with_log(t);
    const noon = noon_of(2);
    log_add(app, noon - HOUR_MS, 'request_end] 200 0.002s site');
    log_add(app, noon, 'service_start_begin] service=crm instance=1');
    log_add(app, noon + 2000, 'service_start_end_ok] 2.000s service=crm instance=1 remote=laptop');
    log_add(app, noon + HOUR_MS, 'service_stop_begin] service=crm instance=1 reason="idle for 10m"');
    log_add(app, noon + HOUR_MS, 'service_stop_end_ok] 0.100s service=crm instance=1');
    const now = Date.now();
    log_add(app, now - 3000, 'service_start_begin] service=crm instance=1');
    const half = line_of(now - 1000, 'service_start_end_ok] 2.000s service=crm instance=1 remote=laptop');
    fs.appendFileSync(log_file_of(app, now), half.slice(0, 50));
    Object.assign(app.service_by_name.crm.state.instances[0], {phase: 'starting', began_at: now - 3000});

    // Three pages at once
    const [first] = await Promise.all([1, 2, 3].map(() => service_uptime_read(app, 'crm', now - 7*DAY_MS)));
    const past = ['unknown', 'asleep', 'starting', 'running', 'asleep'];
    assert.deepStrictEqual(first.spans.map(v => v.state), past.concat('starting'));

    // What was read is not read again: it is gone from the files, and still in the answer
    fs.writeFileSync(log_file_of(app, noon), '');
    const text = fs.readFileSync(log_file_of(app, now), 'utf8');
    fs.writeFileSync(log_file_of(app, now), `${text.replace('service=crm', 'service=xxx')}${half.slice(50)}\n`);
    Object.assign(app.service_by_name.crm.state.instances[0], {phase: 'running', started_at: now - 1000});
    const {since, until, spans} = await service_uptime_read(app, 'crm', now - 7*DAY_MS);
    assert.deepStrictEqual(spans.map(v => v.state), past.concat('starting', 'running'));
    assert.deepStrictEqual([spans[0].since, spans.at(-1).until], [since, until]);
    assert.deepStrictEqual(spans[4], {since: noon + HOUR_MS, until: now - 3000, state: 'asleep', why: 'idle for 10m'});
    assert.ok(spans.every((v, i) => (i === 0) || (v.since === spans[i - 1].until)), 'each from where the one before it ended');
});

test('no more days are read than are asked for, and none is kept for ever', async function (t) {
    const app = app_with_log(t);
    for (let i = 0; i < 20; i++) {
        log_add(app, noon_of(i + 1), 'service_adopt_ok] service=crm instance=1 remote=laptop');
    }
    await service_uptime_read(app, 'crm', Date.now() - 2*DAY_MS);
    assert.ok(app.uptime_days.size <= 3, `${app.uptime_days.size} days`);
    app.uptime_days.set('20200101.log', {offset: 0, begins: null, events: []});
    const {since, spans} = await service_uptime_read(app, 'crm', 0);
    assert.ok(app.uptime_days.size <= 9, `${app.uptime_days.size} days`);
    assert.strictEqual(app.uptime_days.has('20200101.log'), false);
    assert.ok(Date.now() - since < 8*DAY_MS + 60000, 'eight days at the most');
    assert.strictEqual(spans.some(v => (v.state === 'unknown')), false, 'the log goes further back');
});

// The page asks the moment the phase changes, and the line that says why is on its way to the file
test('a line just written is read', async function (t) {
    const app = app_with_log(t);
    app.file_log.dead = false;
    t.after(() => app.file_log.stream.end());
    for (let i = 0; i < 20; i++) {
        log_event(app, 'service_start_begin', {service: 'crm', instance: 1});
        log_event(app, 'service_stop_begin', {service: 'crm', instance: 1, reason: `idle for ${i}m`});
        log_event(app, 'service_stop_end_ok', '0.001s', {service: 'crm', instance: 1});
        const {spans} = await service_uptime_read(app, 'crm', Date.now() - HOUR_MS);
        assert.strictEqual(spans.at(-1).why, `idle for ${i}m`);
    }
});

// The last line of the one before is the last sign of it, over midnight too, and where a power
// cut left half a line
test('serviceman killed is off from its last line to the first one of the next', async function (t) {
    const app = app_with_log(t);
    const evening = noon_of(3) + 11*HOUR_MS;
    const morning = noon_of(2) - 4*HOUR_MS;
    const noon = noon_of(2);
    log_add(app, evening - HOUR_MS, 'service_adopt_ok] service=crm instance=1 remote=laptop');
    log_add(app, evening, 'request_end] 200 0.002s crm');
    serviceman_begins(app, morning, 'c0000000000b');
    log_add(app, morning + 1000, 'service_adopt_ok] service=crm instance=1 remote=laptop');
    log_add(app, noon, 'request_end] 200 0.002s crm');
    fs.appendFileSync(log_file_of(app, noon), `[${new Date(noon + 1000).toISOString()}][c1][request_beg`);
    serviceman_begins(app, noon + HOUR_MS, 'c0000000000c');
    log_add(app, noon + HOUR_MS + 1000, 'service_adopt_ok] service=crm instance=1 remote=laptop');
    Object.assign(app.service_by_name.crm.state.instances[0], {phase: 'running', started_at: evening - HOUR_MS});
    const {spans} = await service_uptime_read(app, 'crm', noon_of(3));
    const why = 'no line from it: it was killed, or its computer went down';
    assert.deepStrictEqual(spans.filter(v => (v.state === 'off')), [
        {since: evening, until: morning, state: 'off', why},
        {since: noon + 1000, until: noon + HOUR_MS, state: 'off', why},
    ]);
    assert.deepStrictEqual(spans.map(v => v.state), ['unknown', 'running', 'off', 'running', 'off', 'running']);
});

// A program prints what it likes, a visitor asks for any address
test('what looks like such a line inside another one is none', async function (t) {
    const app = app_with_log(t);
    const now = Date.now();
    log_add(app, noon_of(1), 'service_stop_begin] service=crm instance=1 reason="idle for 10m"');
    log_add(app, noon_of(1), 'service_stop_end_ok] 0.000s service=crm instance=1');
    log_add(app, now - 3000, `program_stdout] service=crm ${line_of(now - 3000, 'service_start_begin] service=crm instance=1')}`);
    log_add(app, now - 2000, 'request_begin] GET /][service_start_end_ok] 1.000s service=crm instance=1 remote=laptop');
    log_add(app, now - 1000, 'service_started] service=crm instance=1');
    fs.appendFileSync(log_file_of(app, now), 'service_start_begin service=crm instance=1\n[no line][of the log]\n\n]\n');
    const {spans} = await service_uptime_read(app, 'crm', noon_of(1));
    assert.deepStrictEqual(spans.map(v => v.state), ['asleep']);
});

test('the route: a service\'s spans since a time; 404, 400 and 409 with words; the owner\'s alone', async function (t) {
    const here = await serviceman_start(t);
    const since = Date.now() - HOUR_MS;
    const answer = await here.ask(`/api/v1/services/crm/uptime?since=${since}`);
    assert.strictEqual(answer.status, 200, answer.body);
    const {spans} = JSON.parse(answer.body);
    assert.deepStrictEqual(spans.map(v => v.state), ['unknown', 'asleep']);
    assert.strictEqual(spans[0].since, since);
    const said = [];
    for (const [name, query] of [['nothing', ''], ['site', ''], ['desk', ''], ['crm', '?since=yesterday'], ['crm', '?since=-1'], ['crm', '']]) {
        const {status, body} = await here.ask(`/api/v1/services/${name}/uptime${query}`);
        said.push([status, JSON.parse(body).error]);
    }
    assert.deepStrictEqual(said, [
        [404, 'no service named "nothing"'],
        [400, 'site is not started by serviceman, and it does not know when it runs'],
        [400, 'desk is not started by serviceman, and it does not know when it runs'],
        [400, 'since is a time in milliseconds: "yesterday"'],
        [400, 'since is a time in milliseconds: "-1"'],
        [200, undefined],
    ]);

    // Every right there is, and the service on a machine of its own, open no such route
    assert.strictEqual(control_route_right('GET', '/api/v1/services/crm/uptime'), null);
    const made = await here.ask('/api/v1/tokens', {method: 'POST', body: JSON.stringify({label: 'a looker', remotes: ['laptop'], rights: ['status', 'metrics']})});
    const {token} = JSON.parse(made.body);
    assert.strictEqual((await here.ask('/api/v1/status', {token})).status, 200);
    const refused = await here.ask('/api/v1/services/crm/uptime', {token});
    assert.strictEqual(refused.status, 403);
    assert.strictEqual(refused.body.includes('spans'), false);
    assert.notStrictEqual((await here.ask('/api/v1/services/crm/uptime', {token: null})).status, 200);

    here.app.file_log = null;
    const none = await here.ask('/api/v1/services/crm/uptime');
    assert.deepStrictEqual([none.status, JSON.parse(none.body).error], [409, 'serviceman writes no log file (SERVICEMAN_LOG_DIR=none), and that is where this comes from: nothing is known']);
});

test('a copy found gone has a line of its own, once, and serviceman\'s own sleep too', function (t) {
    const app = app_with_log(t);
    const service = app.service_by_name.crm;
    const [instance] = service.state.instances;
    Object.assign(instance, {phase: 'running', started_at: Date.now() - 1000});
    instance_gone(app, service, instance, 'socket hang up');
    instance_gone(app, service, instance, 'connect ECONNREFUSED 127.0.0.1:8081');
    assert.strictEqual(instance.phase, 'stopped');
    const now = Date.now();
    serviceman_slept(app, now - 5000, now);
    serviceman_slept(app, now - 59000, now);
    serviceman_slept(app, now - 8*HOUR_MS, now);
    assert.deepStrictEqual(app.log_lines.map(v => v.replace(/^\[[^\]]*\]\[[^\]]*\]/, '')), [
        '[service_gone] service=crm instance=1 reason="socket hang up"',
        `[serviceman_slept] since=${new Date(now - 8*HOUR_MS).toISOString()} for="8h 0s"`,
    ], 'a busy moment is no sleep');
});

// Noon, so many days ago
function noon_of(days)
{
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12).getTime();
}

function line_of(at, rest)
{
    return `[${new Date(at).toISOString()}][c00000000001][${rest}`;
}

function log_add(app, at, rest)
{
    fs.appendFileSync(log_file_of(app, at), `${line_of(at, rest)}\n`);
}

// The first lines of a serviceman, all in the group it is itself
function serviceman_begins(app, at, group)
{
    const time = new Date(at).toISOString();
    fs.appendFileSync(log_file_of(app, at), [
        `[${time}][${group}][group_spawn]`,
        `[${time}][${group}][config_read] services=3`,
        `[${time}][${group}][serviceman_begin] config=serviceman.json services=3 remotes=1`,
        '',
    ].join('\n'));
}

function app_with_log(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-uptime-'));
    t.after(() => fs.rmSync(dir, {recursive: true}));
    return Object.assign(app_from_config(config_from_json({services: SERVICES, remotes: [{name: 'laptop', token: 'c'.repeat(32)}]}, dir)), {file_log: {dir, day: null, stream: null, dead: true}});
}

async function serviceman_start(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-uptime-'));
    const config_path = path.join(dir, 'serviceman.json');
    fs.writeFileSync(config_path, JSON.stringify({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'laptop', token: 'c'.repeat(32)}],
        services: SERVICES,
    }));
    fs.mkdirSync(path.join(dir, 'logs'));
    const app = Object.assign(app_from_config(await profile_from_db(config_path)), {state_dir: path.join(dir, 'data')});
    app.file_log = {dir: path.join(dir, 'logs'), day: null, stream: null, dead: true};
    log_add(app, Date.now(), 'serviceman_listen] address=127.0.0.1:80');
    const {server, control} = await server_start(app);
    t.after(function () {
        for (const door of [server, control]) {
            door.close();
            door.closeAllConnections();
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return {app, ask: (asked, options) => fetch_host(Object.assign({port: control.address().port, path: asked}, options))};
}
