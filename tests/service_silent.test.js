const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const health_from_views = require('../src/main/src/helpers/health_from_views');
const health_seen_now = require('../src/main/src/helpers/health_seen_now');
const http = require('http');
const path = require('path');
const problems_check = require('../src/main/src/helpers/problems_check');
const test = require('node:test');
const view_from_service = require('../src/main/src/helpers/view_from_service');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const NOW = Date.parse('2026-10-16T09:00:00Z');

// Health had a printer nobody could print on as red, "not on laptop", and every other page had it
// as green, "answers": the dot said only that serviceman had nothing to start
test('what the last look heard from a service goes with it, until it is started again', async function (t) {
    const printer = http.createServer((req, res) => res.end());
    t.after(() => printer.close());
    await new Promise(function (resolve) {
        printer.listen(0, '127.0.0.1', resolve);
    });
    const port = printer.address().port;
    const app = app_from_config(config_from_json({
        listen: {},
        control: {host: 'serviceman.localhost'},
        services: [{name: 'printer', type: 'external', publish: {host: 'printer.localhost'}, upstream: `127.0.0.1:${port}`}],
    }, '/tmp'));
    const service = app.service_by_name.printer;
    function answer_now() {
        return view_from_service(service, Date.now(), health_seen_now(app)).instances[0].answer;
    }
    assert.strictEqual(answer_now(), null, 'nobody has asked it yet');

    await problems_check(app);
    assert.strictEqual(answer_now().state, 'ok');

    await new Promise(function (resolve) {
        printer.close(resolve);
    });
    await problems_check(app);
    assert.deepStrictEqual([answer_now().state, answer_now().text], ['bad', 'no answer']);
    assert.strictEqual(answer_now().detail, `nothing listens at 127.0.0.1:${port}`);

    const laptop = {state: {phase: 'offline'}};
    app.remote_by_name.laptop = laptop;
    service.state.instances[0].remote = 'laptop';
    assert.strictEqual(answer_now(), null, 'its machine went since: the way to it is gone');
    laptop.state.phase = 'online';
    assert.strictEqual(answer_now().state, 'bad');

    service.state.instances[0].started_at = app.health_seen.checked_at + 1;
    assert.strictEqual(answer_now(), null, 'it came up after the look: it is not the one asked');
    assert.strictEqual(view_from_service(service, Date.now()).instances[0].answer, null, 'a view made with no look at hand');
});

test('a service that does not answer is red on every page, and says so in the same words', async function () {
    const [service_dot, service_state_word, service_trouble_said] = await imported('service_dot', 'service_state_word', 'service_trouble_said');
    function said(...answers) {
        const printer = service('printer', answers);
        return [service_dot(printer, []), service_state_word(printer), service_trouble_said(printer, [], NOW)];
    }
    assert.deepStrictEqual(said('ok'), ['running', 'answers', '']);
    assert.deepStrictEqual(said(null), ['running', 'answers', ''], 'nobody has asked it yet');
    assert.deepStrictEqual(said('bad'), ['failed', 'no answer', 'does not answer on laptop']);
    assert.deepStrictEqual(said('ok', 'bad', 'ok'), ['failed', '2 of 3 answer', '1 of 3 copies does not answer']);
    assert.deepStrictEqual(said('bad', 'ok', 'bad'), ['failed', '1 of 3 answers', '2 of 3 copies do not answer']);
    assert.deepStrictEqual(said('bad', 'bad'), ['failed', 'no answer', '2 of 2 copies do not answer']);

    const stopped = Object.assign(service('printer', ['bad']), {phase: 'stopped', policy: {start: 'on_demand'}});
    assert.deepStrictEqual([service_dot(stopped, []), service_state_word(stopped)], ['stopped', 'asleep'], 'what it was asked is past');
    const laptop = {name: 'laptop', phase: 'offline', left_at: null};
    const away = service('printer', ['ok']);
    assert.deepStrictEqual([service_dot(away, [laptop]), service_state_word(away, [laptop]), service_trouble_said(away, [laptop], NOW)], ['failed', 'machine offline', 'machine offline'], 'the way to it is through its machine');
    const old = service('printer', ['ok']);
    delete old.instances;
    assert.strictEqual(service_dot(old, []), 'running', 'a status that names no copies');
});

test('Home, Services, Addresses, Authwall and Databases draw it as Health does', async function () {
    const [home_pane, services_pane, addresses_pane, authwall_pane, databases_pane] = await imported('home_pane', 'services_pane', 'addresses_pane', 'authwall_pane', 'databases_pane');
    const services = [service('printer', ['bad']), service('photos', ['ok'])];
    const state = {now: NOW, listen: {port: 3000}, apps: null, services, remotes: [], health: null};

    const cell = component_drive(home_pane, {state, tallies: {}}).service_cells[0];
    assert.deepStrictEqual([cell.dot, cell.tone, cell.line, cell.url], ['failed', 'bad', 'does not answer on laptop', '']);

    const list = component_drive(services_pane, {state, remote: null, embedded: false});
    const row = list.rows.find(v => v.name === 'printer');
    assert.deepStrictEqual([row.tone, row.pill, row.state, row.line], ['bad', 'bad', 'no answer', 'does not answer on laptop']);
    assert.deepStrictEqual(list.chips.map(v => `${v.label} ${v.count}`), ['All 2', 'Running 1', 'Asleep 0', 'Needs you 1'], 'each service is under one chip');
    assert.deepStrictEqual(list.foot.map(v => v.text), ['2 services', '1 running', '1 needs you']);
    list.show = 'running';
    assert.deepStrictEqual(list.rows.map(v => v.name), ['photos']);

    const addresses = component_drive(addresses_pane, {state, remote: null});
    assert.deepStrictEqual(services.map(v => addresses.row_of('serviceman', v.name, 'a', 'u', '', v, null).phase), ['failed', 'running']);

    const walls = component_drive(authwall_pane, {state});
    const wall = walls.row_of({name: 'printer', team: '', names: 0, apps: []});
    assert.deepStrictEqual([wall.pill, wall.pill_tone, wall.edge], ['no answer', 'bad', 'bad']);

    const given = databases_pane.computed.given_rows.call({
        open_database: {envs: {printer: 'DATABASE_URL'}, apps: ['printer']},
        open_server: {engine: 'postgres', online: true, stores: []},
        state,
    });
    assert.deepStrictEqual(given.map(v => [v.word, v.tone]), [['no answer', 'bad']]);
});

test('the note on its own page says why, and what to do', async function () {
    const [service_note_said] = await imported('service_note_said');
    const online = {name: 'laptop', phase: 'online', left_at: null};
    function said(view, machine) {
        const note = service_note_said(Object.assign({said: [], copy: null}, view), machine, NOW);
        return (note === null) ? null : [note.tone, note.title, note.text, note.action];
    }
    assert.strictEqual(said(service('printer', ['ok']), online), null);
    assert.deepStrictEqual(said(service('printer', ['bad']), online), ['bad', 'Does not answer on laptop', 'Nothing listens at 127.0.0.1:9100 on laptop. serviceman does not start it: see that it runs on laptop.', '']);
    assert.deepStrictEqual(said(Object.assign(service('notes', ['bad', 'ok']), {type: 'docker'}), online), ['bad', '1 of 2 copies does not answer', 'Nothing listens at 127.0.0.1:9100 on laptop. Restart it; its log says why it stopped answering.', 'logs']);
    assert.strictEqual(said(Object.assign(service('notes', ['bad']), {type: 'docker', doing: 'restarting'}), online)[1], 'Restarting on laptop', 'what is done about it now');
    assert.deepStrictEqual(said(service('printer', ['bad']), {name: 'laptop', phase: 'offline', left_at: null}), ['busy', 'laptop is offline', 'It answers again once the machine is back. Nothing is lost: its settings wait here.', 'machine']);
});

test('Health says of a service what its own page says', async function () {
    const [service_dot, service_state_word] = await imported('service_dot', 'service_state_word');
    const remotes = [machine('laptop', 'online'), machine('vps2', 'offline')];
    const services = [
        service('router', ['ok']),
        service('printer', ['bad']),
        service('pool', ['ok', 'bad', 'ok']),
        Object.assign(service('far', []), {remotes: ['vps2']}),
        Object.assign(service('notes', []), {type: 'docker', phase: 'stopped', remotes: ['vps2'], policy: {start: 'on_demand'}}),
        Object.assign(service('wiki', [null]), {type: 'files', remotes: []}),
        Object.assign(service('files', []), {type: 'shell', phase: 'stopped', policy: {start: 'on_demand'}}),
        Object.assign(service('speech', []), {type: 'shell', phase: 'stopped', error: 'no such image', policy: {start: 'on_demand'}}),
    ];
    const items = new Map([['service:router:1', answer('ok')], ['service:printer:1', answer('bad')], ['service:pool:1', answer('ok')], ['service:pool:2', answer('bad')], ['service:pool:3', answer('ok')]]);
    const health = health_from_views({now: NOW, agent_built: 'b1', logline: null, services, remotes, forwards: [], problems: []}, {checked_at: NOW, items});
    const rows = health.areas.find(v => v.key === 'services').rows;
    assert.deepStrictEqual(rows.map(v => [v.service, v.state, v.checks[0].text]), [
        ['router', 'ok', 'answers'],
        ['printer', 'bad', 'no answer'],
        ['pool', 'bad', '2 of 3 answer'],
        ['far', 'bad', 'machine offline'],
        ['notes', 'bad', 'machine offline'],
        ['wiki', 'ok', 'served'],
        ['files', 'none', 'asleep'],
        ['speech', 'bad', 'asleep'],
    ]);
    for (const [index, row] of rows.entries()) {
        assert.strictEqual(service_state_word(services[index], remotes), row.checks[0].text, row.service);
        assert.strictEqual(service_dot(services[index], remotes) === 'failed', row.state === 'bad', row.service);
    }
    assert.strictEqual(rows[1].checks[1].text, 'not on laptop', 'where it was asked');
    assert.strictEqual(rows[5].checks.length, 1, 'serviceman reads its files itself: nobody asks it');
    assert.strictEqual(rows[7].checks[0].detail, 'no such image');
});

async function imported(...names)
{
    const out = [];
    for (const name of names) {
        out.push((await import(path.join(PUBLIC, `${name}.js`))).default);
    }
    return out;
}

// What a copy answered the last look, as problems_check keeps it
function answer(state)
{
    return {state, text: (state === 'bad') ? 'no answer' : 'in 3 ms', detail: (state === 'bad') ? 'nothing listens at 127.0.0.1:9100 on laptop' : null};
}

function machine(name, phase)
{
    return {name, title: null, phase, left_at: null, agent_version: null, uptime_ms: null, latency_ms: 4, error: null, doors: null, machine: null, logline: {logs: 'off', error: null, status: null}};
}

// An address that already runs, a copy of it for each answer it gave the last look
function service(name, answers)
{
    return {
        name,
        title: null,
        type: 'external',
        image: null,
        phase: 'running',
        doing: null,
        progress_text: null,
        error: null,
        gave_up: false,
        remotes: ['laptop'],
        policy: {start: 'always', instances: {max: answers.length}},
        publish: {hosts: [`${name}.localhost`]},
        stop_in_ms: null,
        uptime_ms: 60000,
        instances_running: answers.length,
        instances: answers.map((v, i) => ({slot: i + 1, phase: 'running', remote: 'laptop', upstream: ((v === null) ? null : '127.0.0.1:9100'), starting_ms: null, answer: ((v === null) ? null : answer(v))})),
    };
}
