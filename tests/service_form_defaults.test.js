const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const test = require('node:test');

const NOTES = {name: 'notes', type: 'docker', remote: 'vps1', image: 'demo/notes', publish: {host: 'notes.localhost', port: 80}};

test('a service that says nothing of its policy shows what the config’s defaults give it, as it runs', async function () {
    const cases = [
        {defaults: undefined, says: 'starts at the first request, sleeps after the default 10m idle, restarts when it stops badly'},
        {defaults: {}, says: 'starts at the first request, sleeps after the default 10m idle, restarts when it stops badly'},
        {defaults: {stop_after_idle: '30m'}, says: 'starts at the first request, sleeps after the default 30m idle, restarts when it stops badly'},
        {defaults: {stop_after_idle: false}, says: 'starts at the first request, never sleeps, restarts when it stops badly'},
        {defaults: {start: 'always', restart: 'never'}, says: 'starts with serviceman and stays up, never restarted'},
        {defaults: {request_timeout: false}, says: 'starts at the first request, sleeps after the default 10m idle, restarts when it stops badly, requests wait forever'},
    ];
    for (const item of cases) {
        const form = await form_of(NOTES, item.defaults);
        assert.strictEqual(form.summary_of('policy', form.model).lines.join(', '), item.says);
        assert.deepStrictEqual(form.entry_of(form.model), NOTES, 'nothing of it is written into the service');
    }
});

test('a box left empty shows the default it stands for', async function () {
    const given = {stop_after_idle: '30m', start_tries: 5, start_timeout: '90s', stop_timeout: '20s', request_timeout: '3m'};
    const form = await form_of(NOTES, given);
    for (const key of Object.keys(given)) {
        assert.strictEqual(form.given[key], given[key]);
    }
    const own = await form_of(NOTES, {stop_after_idle: false, request_timeout: false});
    assert.deepStrictEqual([own.given.stop_after_idle, own.given.request_timeout], ['10m', '60s'], 'a time asked for where the default is never starts from serviceman’s own');
});

test('what is picked against the config’s defaults is written, so the service runs so', async function () {
    const always = {start: 'always', restart: 'never', stop_after_idle: false, request_timeout: false};
    const cases = [
        {defaults: {start: 'always'}, change: {start: 'on_demand'}, policy: {start: 'on_demand'}, runs: {start: 'on_demand'}},
        {defaults: {}, change: {start: 'always'}, policy: {start: 'always'}, runs: {start: 'always'}},
        {defaults: always, change: {start: 'on_demand', restart: 'on_failure', never_stop: false, never_request_timeout: false}, policy: {start: 'on_demand', restart: 'on_failure', stop_after_idle: '10m', request_timeout: '60s'}, runs: {start: 'on_demand', restart: 'on_failure', stop_after_idle_ms: 600000, request_timeout_ms: 60000}},
        {defaults: {stop_after_idle: '30m'}, change: {never_stop: true}, policy: {stop_after_idle: false}, runs: {stop_after_idle_ms: null}},
        {defaults: {stop_after_idle: false}, change: {never_stop: false, stop_after_idle: '2m'}, policy: {stop_after_idle: '2m'}, runs: {stop_after_idle_ms: 120000}},
        {defaults: always, change: {}, policy: undefined, runs: {start: 'always', restart: 'never', stop_after_idle_ms: null, request_timeout_ms: null}},
    ];
    for (const item of cases) {
        const form = await form_of(NOTES, item.defaults);
        Object.assign(form.model, item.change);
        const entry = form.entry_of(form.model);
        assert.deepStrictEqual(entry.policy, item.policy);
        const policy = config_from_json({defaults: item.defaults, remotes: [{name: 'vps1', token: 'a'.repeat(32)}], services: [entry]}, __dirname).services[0].policy;
        for (const key of Object.keys(item.runs)) {
            assert.strictEqual(policy[key], item.runs[key], `${key} with ${JSON.stringify(item.defaults)}`);
        }

        // Opened again, it shows what was picked
        const again = await form_of(entry, item.defaults);
        for (const key of Object.keys(item.change)) {
            assert.strictEqual(again.model[key], item.change[key], key);
        }
    }
});

test('the config the server runs on keeps its defaults, for the page to show', function () {
    assert.deepStrictEqual(config_from_json({defaults: {stop_after_idle: '30m'}, services: []}, __dirname).defaults, {stop_after_idle: '30m'});
    assert.deepStrictEqual(config_from_json({services: []}, __dirname).defaults, {});
});

async function form_of(entry, defaults)
{
    return component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, defaults, names: [], remotes: [], tied: [], stands: 'served', start: ''});
}
