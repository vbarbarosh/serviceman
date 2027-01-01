const assert = require('assert');
const service_uptime_spans = require('../src/main/src/helpers/service_uptime_spans');
const test = require('node:test');
const uptime_event_from_line = require('../src/main/src/helpers/uptime_event_from_line');

const DAY = '2026-12-30';
const ASLEEP = {state: 'asleep', why: ''};

// A visit starts it, ten quiet minutes put it to sleep, twice over
test('what the log says of a service is when it ran, slept and started, and why it slept', function () {
    assert.deepStrictEqual(spans_said(`
        10:02:00 service_start_begin service=crm instance=1 type=shell of=["laptop"]
        10:02:02.100 service_start_end_ok 2.100s service=crm instance=1 remote=laptop
        10:24:00 service_stop_begin service=crm instance=1 reason="idle for 10m"
        10:24:01 service_stop_end_ok 1.000s service=crm instance=1
        12:00:00 service_start_begin service=crm instance=1 type=shell of=["laptop"]
        12:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        12:30:00 service_stop_begin service=crm instance=1 reason="asked from the control page"
        12:30:01 service_stop_end_ok 1.000s service=crm instance=1
    `, {phase: 'stopped'}), [
        '09:00:00 – 10:02:00 asleep',
        '10:02:00 – 10:02:02 starting',
        '10:02:02 – 10:24:01 running',
        '10:24:01 – 12:00:00 asleep: idle for 10m',
        '12:00:00 – 12:00:01 starting',
        '12:00:01 – 12:30:01 running',
        '12:30:01 – 18:00:00 stopped: by hand',
    ]);
});

// The other services of the same log, and what a program printed, are none of it
test('before the first line known it stood as that line says; with no line at all, as it stands now', function () {
    assert.deepStrictEqual(spans_said(`
        11:00:00 service_stop_begin service=crm instance=1 reason="new image"
        11:00:05 service_stop_end_ok 5.000s service=crm instance=1
        11:00:05 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        11:00:06 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        11:30:00 service_start_begin service=crm-2 instance=1 type=docker of=["laptop"]
    `, {phase: 'running', started_at: at('11:00:06')}), [
        '09:00:00 – 11:00:05 running',
        '11:00:05 – 11:00:05 stopped: new image',
        '11:00:05 – 11:00:06 starting',
        '11:00:06 – 18:00:00 running',
    ], 'a stop that a start follows in the same moment says why the run ended');
    assert.deepStrictEqual(spans_said('', {phase: 'running', started_at: at('07:00:00')}), ['09:00:00 – 18:00:00 running']);
    assert.deepStrictEqual(spans_said('', {phase: 'lost', remote: 'laptop'}), ['09:00:00 – 18:00:00 away: laptop']);
    assert.deepStrictEqual(spans_said('', {phase: 'stopped'}), ['09:00:00 – 18:00:00 asleep'], 'never started');
    assert.deepStrictEqual(spans_said('', {phase: 'stopped'}, {held: true}), ['09:00:00 – 18:00:00 stopped: by hand']);
    assert.deepStrictEqual(spans_said('', {phase: 'stopped'}, {rest: {state: 'stopped', why: ''}}), ['09:00:00 – 18:00:00 stopped'], 'one that never sleeps');
});

test('a start that fails is a failure with its reason, and several one after another are one', function () {
    assert.deepStrictEqual(spans_said(`
        10:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        10:00:30 service_start_end_error 30.000s service=crm instance=1 failures=1 reason="listening on 8099, not on 8082"
        11:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        11:00:05 service_start_end_ok 5.000s service=crm instance=1 remote=laptop
    `, {phase: 'running', started_at: at('11:00:05')}), [
        '09:00:00 – 10:00:00 asleep',
        '10:00:00 – 10:00:30 starting',
        '10:00:30 – 11:00:00 failed: listening on 8099, not on 8082',
        '11:00:00 – 11:00:05 starting',
        '11:00:05 – 18:00:00 running',
    ]);

    // A program that ends a third of a second after each start, once before its start is over
    const tries = [];
    for (const [minute, i] of [['10:00', 1], ['10:01', 2], ['10:02', 3]]) {
        tries.push(`${minute}:00 service_start_begin service=bot instance=1 type=shell of=["laptop"]`);
        tries.push(`[${minute}:00.010][p${i}] program_begin remote=laptop service=bot slot=1 pid=${i} argv="bin/run"`);
        tries.push((i === 2) ? `[${minute}:00.030][p${i}] program_end remote=laptop service=bot slot=1 how="code 3"` : '');
        tries.push(`${minute}:00.050 service_start_end_ok 0.050s service=bot instance=1 remote=laptop`);
        tries.push((i === 2) ? '' : `[${minute}:00.300][p${i}] program_end remote=laptop service=bot slot=1 how="code 3"`);
    }
    assert.deepStrictEqual(spans_said(tries.join('\n'), {phase: 'failed', stopped_at: at('10:02:00.300')}, {name: 'bot'}), [
        '09:00:00 – 10:00:00 asleep',
        '10:00:00 – 18:00:00 failed 3 times: exited: code 3',
    ]);
});

test('a program that ends by itself stopped or failed, by how; the end of the one before it is not its own', function () {
    assert.deepStrictEqual(spans_said(`
        10:00:00 service_start_begin service=crm instance=1 type=shell of=["laptop"]
        [10:00:00.010][p1] program_begin remote=laptop service=crm slot=1 pid=1 argv="bin/run"
        10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        [11:00:00][p1] program_end remote=laptop service=crm slot=1 how="code 0"
        12:00:00 service_start_begin service=crm instance=1 type=shell of=["laptop"]
        [12:00:00.005][p1] program_end remote=laptop service=crm slot=1 how=gone
        [12:00:00.010][p2] program_begin remote=laptop service=crm slot=1 pid=2 argv="bin/run"
        12:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        [12:00:01.200][p1] program_end remote=laptop service=crm slot=1 how=gone
        13:00:00 service_gone service=crm instance=1 reason="socket hang up"
        [13:00:00.001][p2] program_end remote=laptop service=crm slot=1 how="code 139"
    `, {phase: 'stopped', stopped_at: at('13:00:00')}), [
        '09:00:00 – 10:00:00 asleep',
        '10:00:00 – 10:00:01 starting',
        '10:00:01 – 11:00:00 running',
        '11:00:00 – 12:00:00 stopped: exited: code 0',
        '12:00:00 – 12:00:01 starting',
        '12:00:01 – 13:00:00 running',
        '13:00:00 – 18:00:00 stopped: exited: code 139',
    ]);
});

test('its machine away, and back with it still running or with it gone', function () {
    assert.deepStrictEqual(spans_said(`
        10:00:00 remote_service_lost service=crm remote=laptop
        11:00:00 service_adopt_ok service=crm instance=1 remote=laptop upstream=none
        12:00:00 remote_service_lost service=crm remote=laptop
        12:10:00 service_gone service=crm instance=1 reason="it was not there once its machine was back"
    `, {phase: 'stopped', stopped_at: at('12:10:00')}), [
        '09:00:00 – 10:00:00 running',
        '10:00:00 – 11:00:00 away: laptop',
        '11:00:00 – 12:00:00 running',
        '12:00:00 – 12:10:00 away: laptop',
        '12:10:00 – 18:00:00 stopped: it was not there once its machine was back',
    ]);
});

// serviceman stops nothing it started: what ran is found running by the next one, or is gone
test('serviceman stopped, killed or asleep with its computer is a time of its own, and what ran on ran', function () {
    assert.deepStrictEqual(spans_said(`
        10:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        11:00:00 serviceman_end_ok signal=SIGTERM took=0.001s
        11:30:00 serviceman_begin config=serviceman.json services=1 remotes=1
        11:30:02 service_adopt_ok service=crm instance=1 remote=laptop upstream=none
        13:00:00 serviceman_begin config=serviceman.json services=1 remotes=1
        14:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        14:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        14:30:00 service_stop_begin service=crm instance=1 reason="idle for 10m"
        14:30:01 service_stop_end_ok 1.000s service=crm instance=1
        16:00:00 serviceman_slept since=${DAY}T15:00:00.000Z for="1h 0m"
        17:00:00 serviceman_begin config=serviceman.json services=1 remotes=1
    `, {phase: 'stopped'}, {before: ['11:00:00', '12:40:00', '16:59:00']}), [
        '09:00:00 – 10:00:00 asleep',
        '10:00:00 – 10:00:01 starting',
        '10:00:01 – 11:00:00 running',
        '11:00:00 – 11:30:00 off: stopped',
        '11:30:00 – 12:40:00 running',
        '12:40:00 – 13:00:00 off: killed, or machine down',
        '13:00:00 – 14:00:00 stopped: it was gone when serviceman came back',
        '14:00:00 – 14:00:01 starting',
        '14:00:01 – 14:30:01 running',
        '14:30:01 – 15:00:00 asleep: idle for 10m',
        '15:00:00 – 16:00:00 off: machine asleep',
        '16:00:00 – 16:59:00 asleep: idle for 10m',
        '16:59:00 – 17:00:00 off: killed, or machine down',
        '17:00:00 – 18:00:00 asleep: idle for 10m',
    ]);
});

test('before the log begins nothing is known', function () {
    assert.deepStrictEqual(spans_said(`
        12:00:00 serviceman_begin config=serviceman.json services=1 remotes=1
        13:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        13:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
    `, {phase: 'running', started_at: at('13:00:01')}, {known_since: at('12:00:00'), before: [null]}), [
        '09:00:00 – 12:00:00 unknown',
        '12:00:00 – 13:00:00 asleep',
        '13:00:00 – 13:00:01 starting',
        '13:00:01 – 18:00:00 running',
    ]);
});

test('a renamed service has its past, and one of a removed one\'s name has none of that one\'s', function () {
    const lines = `
        09:10:00 service_start_begin service=shop instance=1 type=docker of=["laptop"]
        09:10:01 service_start_end_ok 1.000s service=shop instance=1 remote=laptop
        09:20:00 config_change change="shop: removed, stopped"
        10:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        11:00:00 service_renamed service=crm name=shop
        11:00:00 config_change change="shop: new service"
        11:00:00 service_stop_begin service=crm instance=1 reason="renamed to shop"
        11:00:01 service_stop_end_ok 1.000s service=crm instance=1
        11:00:01 config_change change="crm: renamed to shop"
        12:00:00 service_start_begin service=shop instance=1 type=docker of=["laptop"]
        12:00:01 service_start_end_ok 1.000s service=shop instance=1 remote=laptop
        13:00:00 config_change change="crm: new service"
        13:00:00 config_change change="machine crm: removed"
        14:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        14:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
    `;

    // A log from before says a removal in other words
    const older = lines.replace('shop: removed, stopped', 'shop: removed from the config — stopped').replace('machine crm: removed', 'remote crm: removed from the config');
    for (const said of [lines, older]) {
        assert.deepStrictEqual(spans_said(said, {phase: 'running', started_at: at('12:00:01')}, {name: 'shop'}), [
            '09:00:00 – 10:00:00 asleep',
            '10:00:00 – 10:00:01 starting',
            '10:00:01 – 11:00:01 running',
            '11:00:01 – 12:00:00 stopped: renamed to shop',
            '12:00:00 – 12:00:01 starting',
            '12:00:01 – 18:00:00 running',
        ]);
        assert.deepStrictEqual(spans_said(said, {phase: 'running', started_at: at('14:00:01')}), [
            '13:00:00 – 14:00:00 asleep',
            '14:00:00 – 14:00:01 starting',
            '14:00:01 – 18:00:00 running',
        ], 'the crm made since begins when it was made');
    }
});

test('a changed definition leaves it running where it is found so, and stopped where it is not', function () {
    const before = `
        10:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        11:00:00 config_change change="crm: definition changed"
    `;
    for (const said of [before, before.replace('definition changed', 'the definition changed')]) {
        assert.deepStrictEqual(spans_said(`${said}
            11:00:01 service_adopt_ok service=crm instance=1 remote=laptop upstream=127.0.0.1:8081
        `, {phase: 'running', started_at: at('10:00:01')}).slice(2), ['10:00:01 – 18:00:00 running']);
        assert.deepStrictEqual(spans_said(said, {phase: 'stopped'}).slice(2), ['10:00:01 – 11:00:00 running', '11:00:00 – 18:00:00 stopped: definition changed']);
    }
});

// The pool is up while one of its copies is, as service_phase has it
test('several copies are one word, as the pages have it', function () {
    assert.deepStrictEqual(spans_said(`
        10:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
        10:30:00 service_start_begin service=crm instance=2 type=docker of=["laptop"]
        10:30:01 service_start_end_ok 1.000s service=crm instance=2 remote=vps1
        11:00:00 remote_service_lost service=crm remote=laptop
        12:00:00 service_stop_begin service=crm instance=2 reason="idle instance, 10m 0s without work"
        12:00:01 service_stop_end_ok 1.000s service=crm instance=2
        13:00:00 service_adopt_ok service=crm instance=1 remote=laptop upstream=none
    `, {phase: 'running', started_at: at('10:00:01')}), [
        '09:00:00 – 10:00:00 asleep',
        '10:00:00 – 10:00:01 starting',
        '10:00:01 – 12:00:01 running',
        '12:00:01 – 13:00:00 away: laptop',
        '13:00:00 – 18:00:00 running',
    ]);
});

test('where the log and the memory of serviceman differ, the memory is right', function () {
    const started = `
        10:00:00 service_start_begin service=crm instance=1 type=docker of=["laptop"]
        10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
    `;
    assert.deepStrictEqual(spans_said(started, {phase: 'stopped', stopped_at: at('17:00:00')}).slice(2), ['10:00:01 – 17:00:00 running', '17:00:00 – 18:00:00 asleep']);
    assert.deepStrictEqual(spans_said(started, {phase: 'failed', stopped_at: at('17:00:00')}).slice(2), ['10:00:01 – 17:00:00 running', '17:00:00 – 18:00:00 failed']);
    assert.deepStrictEqual(spans_said(started, {phase: 'stopping', started_at: at('10:00:01')}).slice(2), ['10:00:01 – 18:00:00 running']);
    assert.deepStrictEqual(spans_said(`${started}
        11:00:00 program_end remote=laptop service=crm slot=1 how="code 1"
    `, {phase: 'running', started_at: at('10:00:01')}).slice(2), ['10:00:01 – 18:00:00 running']);
});

// Its program is seen to have ended before its stop is over, and only that one's line is still to come
test('a service on its way to sleep has why it sleeps, before its stop is over as well', function () {
    for (const [reason, rest, said] of [
        ['idle for 10m', ASLEEP, 'asleep: idle for 10m'],
        ['asked from the control page', ASLEEP, 'stopped: by hand'],
        ['new image', {state: 'stopped', why: ''}, 'stopped: new image'],
    ]) {
        assert.deepStrictEqual(spans_said(`
            10:00:00 service_start_begin service=crm instance=1 type=shell of=["laptop"]
            10:00:01 service_start_end_ok 1.000s service=crm instance=1 remote=laptop
            10:24:00 service_stop_begin service=crm instance=1 reason="${reason}"
        `, {phase: 'stopped', stopped_at: at('10:24:01')}, {rest}).slice(2), ['10:00:01 – 10:24:01 running', `10:24:01 – 18:00:00 ${said}`]);
    }
});

// A line of another sender that holds the words of one of these says nothing; nor does half a line
test('only a whole line of its own sender is read', function () {
    const {SENDERS} = uptime_event_from_line;
    assert.deepStrictEqual(SENDERS.filter(v => v.length < 9), [], 'log_file_find looks at the ninth letter');
    for (const line of ['', 'service_start_begin service=crm', '[2026-12-30T10:00:00.000Z][c1][service_sta', '[2026-12-30T10:00:00.000Z][c1][config_change] change="machine laptop: removed"', '[2026-12-30T10:00:00.000Z][c1][config_change] change="remote laptop: removed from the config"', '[2026-12-30T10:00:00.000Z][c1][config_change] change="crm: stopped on laptop"']) {
        assert.strictEqual(uptime_event_from_line(line), null, line);
    }
    const long = uptime_event_from_line(`[2026-12-30T10:00:00.000Z][c1][service_start_end_error] 0.100s service=crm instance=1 failures=1 reason="${'no '.repeat(500)}"`);
    assert.strictEqual(long.reason.length, 301);
});

// The spans of a service, crm unless told, from 9 to 18 of a day, said a line each. The lines are
// `10:02:00 sender words`, or `[10:02:00][group] sender words`; `before`, for each start of
// serviceman, the time of the last line of the one before
function spans_said(lines, copy, {name = 'crm', rest = ASLEEP, held = false, known_since = null, before = []} = {})
{
    const befores = before.slice();
    const events = [];
    for (const line of lines.split('\n').map(v => v.trim()).filter(v => (v !== ''))) {
        const [, time, group = 'c1', rest_of] = /^\[?([\d:.]+)\]?(?:\[(\w+)\])? (.*)$/.exec(line);
        const event = uptime_event_from_line(`[${new Date(at(time)).toISOString()}][${group}][${rest_of.replace(' ', '] ')}`);
        if (event === null) {
            continue;
        }
        if (event.sender === 'serviceman_begin') {
            const time_before = befores.shift();
            event.before_ms = (time_before === null) ? null : at(time_before);
        }
        events.push(event);
    }
    const copies = [Object.assign({slot: 1, remote: null, began_at: null, started_at: null, stopped_at: null}, copy)];
    const spans = service_uptime_spans(events, {name, since: at('09:00:00'), until: at('18:00:00'), known_since, rest, copies, held});
    return spans.map(v => `${clock(v.since)} – ${clock(v.until)} ${v.state}${(v.starts === undefined) ? '' : ` ${v.starts} times`}${(v.why === '') ? '' : `: ${v.why}`}`);
}

function at(time)
{
    return Date.parse(`${DAY}T${time}Z`);
}

function clock(ms)
{
    return new Date(ms).toISOString().slice(11, 19);
}
