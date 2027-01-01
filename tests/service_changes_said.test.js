const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

const APP = {name: 'notes', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/notes', env: {MODE: 'plain', TOKEN: 'very-long-and-secret'}, publish: {host: 'notes.localhost', port: 8080}};
const IMAGE = {name: 'grafana', type: 'docker', remote: 'vps1', image: 'grafana/grafana', publish: {host: 'grafana.localhost', port: 3000}, volumes: [':/data']};
const SOCKET = {name: 'agency', type: 'external', remote: 'vps1', socket: '~/a.sock', publish: {host: 'agency.localhost'}};
const REMOTES = [{name: 'vps1', title: 'Falkenstein', phase: 'online'}, {name: 'laptop', title: 'Laptop', phase: 'offline'}];

// Its rows as its Settings read them
const ON_VPS1 = {key: '0 vps1', text: 'vps1'};
const MODE = {key: '0 MODE', name: 'MODE', value: 'plain'};
const TOKEN = {key: '1 TOKEN', name: 'TOKEN', value: 'very-long-and-secret'};
const DATA = {key: '0 /data', source: '', target: '/data', readonly: false};

test('a change is said by the label of its field, was and now', async function () {
    const cases = [
        [APP, {port: '8090'}, ['port 8080 → 8090']],
        [APP, {port: ''}, ['port 8080 → none', 'start on demand → always on']],
        [APP, {title: 'My notes'}, ['title none → My notes']],
        [APP, {cwd: '/srv/other'}, ['folder /srv/notes → /srv/other']],
        [APP, {image: 'node:26-alpine'}, ['image none → node:26-alpine']],
        [APP, {places: [Object.assign({}, ON_VPS1, {text: 'laptop'})]}, ['machine Falkenstein → Laptop (offline)']],
        [APP, {places: [ON_VPS1, {key: 1, text: 'laptop'}]}, ['machine Falkenstein → Falkenstein, Laptop (offline)']],
        [APP, {install: 'npm ci'}, ['install line added']],
        [APP, {stop_after_idle: '1h'}, ['sleep after 10m → 1h']],
        [APP, {never_request_timeout: true}, ['request timeout 60s → never']],
        [APP, {auth: 'authwall'}, ['auth none → authwall']],
        [APP, {hosts: [{key: '0 notes.localhost', text: 'notes.example.com'}]}, ['address notes.localhost → notes.example.com']],
        [APP, {redirect: 'http://localhost:8090'}, ['redirect none → http://localhost:8090']],
        [IMAGE, {init: false}, ['init Docker → image']],
        [IMAGE, {prepull: false}, ['pre-pull on → off']],
        [IMAGE, {volumes: []}, ['path /data removed']],
        [IMAGE, {volumes: [DATA, {key: 1, source: '', target: '/cache', readonly: false}]}, ['path /cache added']],
        [IMAGE, {max: '4'}, ['instances 1 → 4']],
        [IMAGE, {min: '1', max: '4', concurrency: '2', cool_down: '5m'}, ['instances 1 → 1–4', 'concurrency any → 2', 'autoscale changed']],
        [SOCKET, {socket: '', upstream: '127.0.0.1:7000'}, ['upstream ~/a.sock → 127.0.0.1:7000']],
    ];
    for (const [entry, change, said] of cases) {
        assert.deepStrictEqual(await said_of(entry, change), said);
    }
});

// The bar is read over a shoulder and stands on every picture of the page
test('a variable and a secret are said by name, never by value', async function () {
    const secret = {key: 1, name: 'smtp', value: 'hidden', copy_from: '', kept: false, length: 0};
    const cases = [
        [{env: [MODE, Object.assign({}, TOKEN, {value: 'another-secret'})]}, ['TOKEN changed']],
        [{env: [MODE, Object.assign({}, TOKEN, {name: 'APP_TOKEN'})]}, ['TOKEN → APP_TOKEN']],
        [{env: [MODE]}, ['TOKEN removed']],
        [{env: [MODE, TOKEN, {key: 1, name: 'SIZE', value: 'a4'}]}, ['SIZE added']],
        [{env: [MODE, TOKEN, {key: 1, name: 'MODE', value: 'fast'}]}, ['MODE added']],
        [{env: [MODE, TOKEN, {key: 1, name: '', value: 'a4'}]}, ['unnamed variable']],
        [{env: [MODE, TOKEN, {key: 1, name: '', value: ''}]}, []],
        [{env: [MODE, Object.assign({}, TOKEN, {key: 1})]}, [], 'taken away and written again as it was'],
        [{secrets: [secret]}, ['secret smtp added']],
        [{secrets: [Object.assign({}, secret, {value: '', copy_from: 'mail'})]}, ['secret smtp added']],
        [{secrets: [Object.assign({}, secret, {name: ''})]}, ['unnamed secret']],
    ];
    for (const [change, said, why] of cases) {
        assert.deepStrictEqual(await said_of(APP, change), said, why);
    }
});

test('its port on other machines is said by the machine', async function () {
    const target = {key: 'notes', remote: 'laptop', kind: 'socket', socket: '~/notes.sock', port: '', original: null};
    for (const [remote, said] of [['laptop', 'Laptop (offline)'], [null, 'serviceman host'], ['', 'unknown machine']]) {
        assert.deepStrictEqual(await said_of(APP, {brought: {port: '', targets: [Object.assign({}, target, {remote})], kept: []}}), [`forward to ${said} added`]);
    }
    const tied = [{label: 'notes', from: {remote: 'vps1', port: 8080}, to: {remote: 'laptop', socket: '~/notes.sock'}, service: 'notes'}];
    assert.deepStrictEqual(await said_of(APP, {brought: {port: '', targets: [target], kept: []}}, tied), []);
    assert.deepStrictEqual(await said_of(APP, {brought: {port: '', targets: [Object.assign({}, target, {kind: 'port', port: '9000'})], kept: []}}, tied), ['forward to Laptop (offline) changed']);
    assert.deepStrictEqual(await said_of(APP, {brought: {port: '', targets: [], kept: []}}, tied), ['forward to Laptop (offline) removed']);
});

// What the bar says once these fields of a service were changed in its Settings
async function said_of(entry, change, tied = [])
{
    const vm = component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, names: [], remotes: REMOTES, tied, stands: 'up'});
    Object.assign(vm.draft, change);
    return vm.foot_changes;
}
