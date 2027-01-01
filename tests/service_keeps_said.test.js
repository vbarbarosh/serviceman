const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const test = require('node:test');
const volumes_of_app = require('../src/main/src/helpers/volumes_of_app');

const SERVICES = '/home/user/serviceman-agent/services';
const REMOTES = [
    {name: 'laptop', title: 'Laptop', phase: 'online', machine: {services: `${SERVICES}/`}, logline: {endpoint: null}},
    {name: 'vps1', title: 'VPS', phase: 'offline', machine: null, logline: {endpoint: null}},
];
const TASKS = {name: 'tasks', type: 'shell', remote: 'laptop', publish: {host: 'tasks.localhost', port: 4100}, command: 'node server.js', cwd: '/home/user/projects/tasks'};
const GRAFANA = {name: 'grafana', type: 'docker', remote: 'laptop', publish: {host: 'grafana.localhost', port: 3000}, image: 'grafana/grafana'};

// The card said of all that keeps nothing by name "it all goes with a restart". A restart takes
// nothing away: a program writes into a folder of its machine, and the container of an image is
// started again as it was. What is written there goes when the container is made again.
test('a program says where its files stay, and an image when they go', async function () {
    assert.deepStrictEqual(await card_of(TASKS), {lines: ['files in /home/user/projects/tasks'], warn: ''});
    assert.deepStrictEqual(await card_of(GRAFANA), {lines: ['no volumes', 'files are lost when the container is recreated'], warn: ''});
    assert.deepStrictEqual(await card_of(Object.assign({volumes: [':/var/lib/grafana', 'conf:/etc/grafana']}, GRAFANA)), {lines: ['volume /var/lib/grafana', 'volume /etc/grafana'], warn: ''});
});

test('a program with no folder of its own named says which one it has', async function () {
    const unnamed = Object.assign({}, TASKS, {cwd: undefined});
    assert.deepStrictEqual((await card_of(unnamed)).lines, [`files in ${SERVICES}`]);
    assert.deepStrictEqual((await card_of(Object.assign({}, TASKS, {cwd: 'tools/tasks'}))).lines, [`files in ${SERVICES}/tools/tasks`]);

    // The one serviceman made for its install line, named in the status; a new one has none yet
    const made = Object.assign({}, unnamed, {lifecycle: {install: 'git clone https://github.com/you/app .'}});
    assert.deepStrictEqual((await card_of(made, 'tasks.07c20748')).lines, [`files in ${SERVICES}/tasks.07c20748`, 'emptied on reinstall']);
    assert.deepStrictEqual((await card_of(made, null)).lines, ['files in new folder', 'emptied on reinstall']);

    // A machine that has not said where its agent keeps what it installs, and one of several
    assert.deepStrictEqual((await card_of(Object.assign({}, made, {remote: 'vps1'}), 'tasks.07c20748')).lines[0], 'files in services/tasks.07c20748');
    assert.deepStrictEqual((await card_of(Object.assign({}, unnamed, {remote: undefined, remotes: ['laptop', 'vps1']}))).lines, ['files in services']);
});

test('a program in an image keeps its folder and what it names, and the rest goes with the container', async function () {
    const inside = Object.assign({}, TASKS, {image: 'node:26-alpine'});
    const rest = 'other files are lost when the container is recreated';
    assert.deepStrictEqual((await card_of(inside)).lines, ['files in /home/user/projects/tasks', rest]);
    assert.deepStrictEqual((await card_of(Object.assign({volumes: [':/cache']}, inside))).lines, ['files in /home/user/projects/tasks', 'volume /cache', rest]);
});

// A path is kept by mounting it into a container: a program on the machine itself has none, and
// the card, and Storage, said that it was kept
test('a path named by a program outside an image is not said to be kept', async function () {
    const outside = Object.assign({volumes: [':/app/data']}, TASKS);
    assert.deepStrictEqual(await card_of(outside), {lines: ['files in /home/user/projects/tasks'], warn: 'Volumes need an image'});

    const services = [outside, Object.assign({}, outside, {name: 'inside', image: 'node:26-alpine', publish: {host: 'inside.localhost', port: 4101}})];
    const config = config_from_json({remotes: [{name: 'laptop', token: 'a'.repeat(32)}], services}, __dirname);
    assert.deepStrictEqual(volumes_of_app({services: config.services}).map(v => [v.name, v.used_by.map(vv => vv.service)]), [['data/inside/app-data', ['inside']]]);
});

test('an app folder keeps its data/ through a new version, as before', async function () {
    const app = Object.assign({}, TASKS, {command: 'bin/run'});
    assert.deepStrictEqual((await card_of(app)).lines, ['/home/user/projects/tasks/data/ kept on update', 'data/logs/: no Logline']);
});

// The closed card Storage and secrets of a service: its lines and what it warns of. `folder` is the
// one the status names (view_from_service)
async function card_of(entry, folder)
{
    const vm = component_drive(await component_from_file('service_form.js', 'service_form'), {original: JSON.parse(JSON.stringify(entry)), names: [], remotes: REMOTES, tied: [], stands: 'up', runs_in: (folder === undefined) ? null : folder});
    const {lines, warn} = vm.summary_of('keep', vm.model);
    return {lines, warn};
}
