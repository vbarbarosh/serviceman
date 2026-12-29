const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const health_from_views = require('../src/main/src/helpers/health_from_views');
const problems_of_services = require('../src/main/src/helpers/problems_of_services');
const test = require('node:test');

const NOW = Date.parse('2026-10-16T09:00:00Z');
const GB = 1024**3;

test('a machine that works is green on every check it has', function () {
    const health = health_from_views(views({remotes: [remote('vps1')]}), seen({'docker:vps1': ok('7 running'), 'firewall:vps1': ok('on, 6 rules')}));
    const row = area(health, 'machines').rows[0];
    assert.strictEqual(row.state, 'ok');
    assert.deepStrictEqual(row.checks.map(v => v.key), ['link', 'agent', 'disk', 'memory', 'cpu', 'updates', 'docker', 'firewall', 'doors']);
    assert.ok(row.checks.every(v => v.state === 'ok'), JSON.stringify(row.checks));
    assert.strictEqual(check_of(row, 'link').text, 'online, 40 ms');
    assert.strictEqual(check_of(row, 'docker').text, '7 running');
    assert.deepStrictEqual(health.counts, {bad: 0, warn: 0, none: 0, ok: 3}, 'the machine, Logline and the machine\'s lines');
});

test('a machine that went is red, says for how long, and has nothing else to say', function () {
    const away = remote('vps1', {phase: 'offline', left_at: NOW - 3*3600*1000, machine: null});
    const health = health_from_views(views({remotes: [away]}), seen({}));
    const row = area(health, 'machines').rows[0];
    assert.strictEqual(row.state, 'bad');
    assert.deepStrictEqual(row.checks.map(v => v.key), ['link']);
    assert.strictEqual(row.checks[0].text, 'offline for 3h 0s');
});

test('a machine not dialled in since serviceman started is not missed', function () {
    const health = health_from_views(views({remotes: [remote('laptop', {phase: 'offline', machine: null})]}), seen({}));
    assert.strictEqual(area(health, 'machines').rows[0].state, 'none');
});

test('a full disk, a stuck agent, security updates and a firewall that is off are said as such', function () {
    const crowded = remote('vps2', {agent_built: 'old', agent_version: '1.17.0', update_refused: 'cannot write ~/serviceman-agent'});
    crowded.machine.disk.free = 0.02*crowded.machine.disk.total;
    crowded.machine.updates = {pending: 9, security: 3, reboot: false};
    const health = health_from_views(views({remotes: [crowded]}), seen({'firewall:vps2': {state: 'warn', text: 'off', detail: null}}));
    const row = area(health, 'machines').rows[0];
    assert.strictEqual(row.state, 'bad');
    assert.strictEqual(check_of(row, 'disk').state, 'bad');
    assert.strictEqual(check_of(row, 'agent').state, 'warn');
    assert.strictEqual(check_of(row, 'agent').text, '1.17.0, will not update');
    assert.strictEqual(check_of(row, 'updates').text, '3 security');
    assert.strictEqual(check_of(row, 'firewall').state, 'warn');
    assert.strictEqual(check_of(row, 'docker').text, 'not asked yet', 'the first minute has nothing to say yet');
});

test('a machine whose engine has no socket its agent reaches has no Docker to speak of: its containers are not looked at', function () {
    const machine = Object.assign({}, remote('vps1').machine, {docker: 'podman 4.9.3', docker_socket: null});
    const off = health_from_views(views({remotes: [remote('vps1', {machine})]}), seen({}));
    assert.strictEqual(check_of(area(off, 'machines').rows[0], 'docker'), undefined);

    machine.docker_socket = '/run/user/1000/podman/podman.sock';
    const on = health_from_views(views({remotes: [remote('vps1', {machine})]}), seen({}));
    assert.strictEqual(check_of(area(on, 'machines').rows[0], 'docker').text, 'not asked yet');
});

test('a container problem turns the machine\'s Docker red, in the problem\'s words', function () {
    const problem = {key: 'container_down:vps1:logline-clickstack-1', kind: 'container', remote: 'vps1', subject: 'logline-clickstack-1 is down on vps1', cause: 'Docker cannot start it', fix: 'docker start logline-clickstack-1'};
    const health = health_from_views(views({remotes: [remote('vps1')], problems: [problem]}), seen({'docker:vps1': ok('6 running, 1 not')}));
    const docker = check_of(area(health, 'machines').rows[0], 'docker');
    assert.strictEqual(docker.state, 'bad');
    assert.strictEqual(docker.text, 'logline-clickstack-1 is down', 'the row names the machine already');
    assert.match(docker.detail, /docker start logline-clickstack-1/);
});

test('a sleeping service is grey, not broken; a failed one and one that does not answer are red', function () {
    const asleep = service('docs', {phase: 'stopped'});
    const failed = service('api', {phase: 'failed', error: 'exit 1'});
    const silent = service('viewer', {phase: 'running', instances: [{slot: 1, phase: 'running', remote: 'vps1'}]});
    const answering = service('echo', {phase: 'running', instances: [{slot: 1, phase: 'running', remote: null}]});
    const problem = {key: 'service_silent:viewer:1', kind: 'service', remote: 'vps1', service: 'viewer', subject: 'viewer does not answer', cause: 'nothing answers at 127.0.0.1:8081 on vps1: connect ECONNREFUSED', fix: 'Restart it'};
    const health = health_from_views(views({services: [asleep, failed, silent, answering], problems: [problem]}), seen({'service:echo:1': ok('in 3 ms')}));
    const rows = area(health, 'services').rows;
    assert.deepStrictEqual(rows.map(v => v.state), ['none', 'bad', 'bad', 'ok']);
    assert.strictEqual(rows[0].checks[0].text, 'asleep');
    assert.strictEqual(rows[2].checks[1].text, 'not on vps1');
    assert.strictEqual(rows[3].checks[1].text, 'in 3 ms');
});

// Only the copies that run were asked: a service that had stopped for good was red in the table
// and had no card, and the bar on top of every page never said it
test('a service serviceman stopped trying to start is a problem, until it starts again or its machine goes', async function () {
    const app = app_from_config(config_from_json({
        listen: {},
        control: {host: 'serviceman.localhost'},
        remotes: [{name: 'desktop', token: 'a'.repeat(32)}],
        services: [{name: 'reports', title: 'Reports', type: 'shell', remote: 'desktop', command: 'bin/run', publish: {host: 'reports.localhost', port: 4300}}],
    }, '/tmp'));
    const state = app.service_by_name.reports.state;
    state.instances[0].remote = 'desktop';
    app.remote_by_name.desktop.state.phase = 'online';
    assert.deepStrictEqual((await problems_of_services(app)).problems, []);

    Object.assign(state, {gave_up_at: 1764460000000, last_error: 'reports: its program ended (code 1) before anything answered on 127.0.0.1:4300 — serviceman stopped trying after 2 starts in a row that failed'});
    assert.deepStrictEqual((await problems_of_services(app)).problems, [{
        key: 'service_failed:reports',
        kind: 'service',
        remote: 'desktop',
        service: 'reports',
        subject: 'Reports does not start',
        cause: 'its program ended (code 1) before anything answered on 127.0.0.1:4300 — serviceman stopped trying after 2 starts in a row that failed',
        fix: 'Its log says why. It stays off until you press Start on its page, change its settings, or its machine comes back.',
        since: 1764460000000,
    }]);
    app.remote_by_name.desktop.state.phase = 'offline';
    assert.deepStrictEqual((await problems_of_services(app)).problems, [], 'the machine has a card of its own');
});

test('Logline down, a machine it refuses, and one near its cap', function () {
    const refused = remote('vps1', {logline: logline_of({last_answer: '401 not from an address this token was issued for'})});
    const full = remote('vps2', {logline: logline_of({waiting: {lines: 2144009, bytes: 950e6, oldest: '2026-10-08T00:00:00Z'}})});
    const quiet = remote('laptop', {logline: Object.assign(logline_of({}), {logs: 'off'})});
    const problems = [
        {key: 'logline_refused:vps1', kind: 'logline', remote: 'vps1', subject: 'Logline does not take vps1\'s lines', cause: 'it answers "401"', fix: 'restart Docker there'},
        {key: 'logline_full:vps2', kind: 'logline', remote: 'vps2', subject: 'vps2\'s lines near the limit', cause: '906 MB of 954 MB', fix: 'let Logline take them'},
    ];
    const health = health_from_views(views({remotes: [refused, full, quiet], problems}), seen({'logline:ui': {state: 'bad', text: 'does not answer', detail: 'ECONNREFUSED'}}));
    const logline = area(health, 'logline').rows[0];
    assert.strictEqual(check_of(logline, 'viewer').state, 'bad');
    assert.strictEqual(check_of(logline, 'store').state, 'ok', 'vps2 had its lines taken a moment ago');
    assert.strictEqual(logline.state, 'bad');
    const rows = area(health, 'lines').rows;
    assert.deepStrictEqual(rows.map(v => v.key), ['logs:vps1', 'logs:vps2'], 'a machine that sends no lines has no row');
    assert.strictEqual(check_of(rows[0], 'sending').state, 'bad');
    assert.strictEqual(check_of(rows[1], 'waiting').state, 'warn');
    assert.strictEqual(check_of(rows[1], 'waiting').text, '2,144,009 lines, near the limit');
    assert.strictEqual(check_of(rows[1], 'sending').state, 'ok');
});

test('Logline\'s store is judged by what the machines hear, not asked from here', function () {
    const sending = remote('vps1');
    const refused = remote('vps2', {logline: logline_of({last_answer: '401 not from an address this token was issued for'})});
    assert.strictEqual(check_of(area(health_from_views(views({remotes: [sending, refused]}), seen({})), 'logline').rows[0], 'store').state, 'ok');
    const all_refused = health_from_views(views({remotes: [refused]}), seen({}));
    assert.strictEqual(check_of(area(all_refused, 'logline').rows[0], 'store').text, 'refuses every machine');
    const one = remote('vps1', {logline: logline_of({waiting: {lines: 1, bytes: 300, oldest: null}})});
    assert.strictEqual(check_of(area(health_from_views(views({remotes: [one]}), seen({})), 'lines').rows[0], 'waiting').text, '1 line');
});

test('nothing set up is said, not counted as broken', function () {
    const health = health_from_views(views({logline: null}), seen({}));
    assert.deepStrictEqual(health.areas.map(v => [v.key, v.rows.length]), [['machines', 0], ['services', 0], ['logline', 1], ['lines', 0], ['forwards', 0]]);
    assert.strictEqual(area(health, 'logline').rows[0].state, 'none');
    assert.deepStrictEqual(health.counts, {bad: 0, warn: 0, none: 1, ok: 0});
    assert.strictEqual(health.checked_at, null);
});

test('a forward that cannot listen is red, one set aside is grey', function () {
    const ends = {from: {remote: 'vps1', socket: null, host: null, port: 3100}, to: {remote: null, here: true, socket: null, host: null, port: 3100}};
    const forwards = [{label: 'loki', state: 'ready', problem: null}, {label: 'db', state: 'cannot_listen', problem: 'vps1 cannot listen: EADDRINUSE'}, {label: 'old', state: 'aside', problem: 'set aside'}].map(v => Object.assign({}, ends, v));
    const rows = area(health_from_views(views({forwards}), seen({})), 'forwards').rows;
    assert.deepStrictEqual(rows.map(v => v.state), ['ok', 'bad', 'none']);
    assert.deepStrictEqual(rows[0].checks.map(v => [v.label, v.text]), [['From → to', 'vps1 :3100 → this host :3100'], ['Status', 'active']]);
    assert.strictEqual(rows[1].checks[1].detail, 'vps1 cannot listen: EADDRINUSE');
});

// Each end as the Forwards page writes it, each machine by its title where it has one
test('a forward says from where to where: a socket file, :port or host:port, by the machines\' titles', function () {
    const forwards = [
        {label: 'logline', state: 'ready', problem: null, from: {remote: 'vps1', socket: null, host: null, port: 8123}, to: {remote: 'laptop', here: false, socket: 'logline.sock', host: null, port: null}},
        {label: 'db', state: 'ready', problem: null, from: {remote: 'vps2', socket: null, host: '10.0.0.5', port: 5432}, to: {remote: 'laptop', here: false, socket: null, host: null, port: 5432}},
    ];
    const remotes = [remote('vps1', {title: 'web.one'}), remote('vps2'), remote('laptop')];
    const rows = area(health_from_views(views({forwards, remotes}), seen({})), 'forwards').rows;
    assert.deepStrictEqual(rows.map(v => v.checks[0].text), ['web.one :8123 → laptop logline.sock', 'vps2 10.0.0.5:5432 → laptop :5432']);
});

function views(over)
{
    return Object.assign({now: NOW, agent_built: 'b1', logline: {endpoint: 'http://192.0.2.10:3000/lines', ui: 'http://192.0.2.10:8081/', admin: 'logline', admin_kept: true}, services: [], remotes: [], forwards: [], problems: []}, over);
}

function seen(items)
{
    return {checked_at: (Object.keys(items).length === 0) ? null : NOW - 20000, items: new Map(Object.entries(items))};
}

function ok(text)
{
    return {state: 'ok', text, detail: null};
}

function remote(name, over)
{
    return Object.assign({
        name,
        title: null,
        phase: 'online',
        agent_version: '1.18.0',
        agent_built: 'b1',
        update_refused: null,
        uptime_ms: 3600*1000,
        left_at: null,
        latency_ms: 40,
        error: null,
        doors: {told: 'v2', wanted: 'v2', peer: '100.64.0.20', error: null},
        machine: {
            docker: 'docker 27.3.1',
            mem: {total: 8*GB, free: 3*GB},
            disk: {path: '/', total: 80*GB, free: 40*GB},
            load: 0.4,
            cpu_busy: 0.12,
            updates: {pending: 0, security: 0, reboot: false},
        },
        logline: logline_of({}),
    }, over);
}

function logline_of(status)
{
    return {
        logs: 'on',
        error: null,
        status: Object.assign({collecting: true, sent: {lines: 1200, batches: 4, bytes: 4e5}, waiting: {lines: 0, bytes: 0, oldest: null}, cap_bytes: 1e9, last_sent_at: '2026-10-16T08:59:30Z', last_answer: 'ok', dir_errors: {}}, status),
    };
}

function service(name, over)
{
    return Object.assign({name, title: null, type: 'docker', phase: 'running', gave_up: false, error: null, uptime_ms: 60000, remotes: [], policy: {start: 'on_demand'}, instances: []}, over);
}

function area(health, key)
{
    return health.areas.find(v => v.key === key);
}

function check_of(row, key)
{
    return row.checks.find(v => v.key === key);
}
