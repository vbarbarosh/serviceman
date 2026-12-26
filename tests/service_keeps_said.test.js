const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const volumes_of_app = require('../src/main/src/helpers/volumes_of_app');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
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
    assert.deepStrictEqual(await card_of(TASKS), {lines: ['its files stay in /home/user/projects/tasks'], warn: ''});
    assert.deepStrictEqual(await card_of(GRAFANA), {lines: ['nothing kept: its files go with its container', 'it is made again when what it runs or keeps changes'], warn: ''});
    assert.deepStrictEqual(await card_of(Object.assign({volumes: [':/var/lib/grafana', 'conf:/etc/grafana']}, GRAFANA)), {lines: ['keeps /var/lib/grafana, /etc/grafana'], warn: ''});
});

test('a program with no folder of its own named says which one it has', async function () {
    const unnamed = Object.assign({}, TASKS, {cwd: undefined});
    assert.deepStrictEqual((await card_of(unnamed)).lines, [`its files stay in ${SERVICES}`]);
    assert.deepStrictEqual((await card_of(Object.assign({}, TASKS, {cwd: 'tools/tasks'}))).lines, [`its files stay in ${SERVICES}/tools/tasks`]);

    // The one serviceman made for its install line, named in the status; a new one has none yet
    const made = Object.assign({}, unnamed, {lifecycle: {install: 'git clone https://github.com/you/app .'}});
    assert.deepStrictEqual((await card_of(made, 'tasks.07c20748')).lines, [`its files stay in ${SERVICES}/tasks.07c20748`, 'emptied when it installs itself again']);
    assert.deepStrictEqual((await card_of(made, null)).lines, ['its files stay in a folder serviceman makes for it', 'emptied when it installs itself again']);

    // A machine that has not said where its agent keeps what it installs, and one of several
    assert.deepStrictEqual((await card_of(Object.assign({}, made, {remote: 'vps1'}), 'tasks.07c20748')).lines[0], 'its files stay in services/tasks.07c20748, in its agent\'s folder');
    assert.deepStrictEqual((await card_of(Object.assign({}, unnamed, {remote: undefined, remotes: ['laptop', 'vps1']}))).lines, ['its files stay in services, in its agent\'s folder']);
});

test('a program in an image keeps its folder and what it names, and the rest goes with the container', async function () {
    const inside = Object.assign({}, TASKS, {image: 'node:26-alpine'});
    const rest = 'all else it writes goes with its container';
    assert.deepStrictEqual((await card_of(inside)).lines, ['its files stay in /home/user/projects/tasks', rest]);
    assert.deepStrictEqual((await card_of(Object.assign({volumes: [':/cache']}, inside))).lines, ['its files stay in /home/user/projects/tasks', 'keeps /cache', rest]);
});

// A path is kept by mounting it into a container: a program on the machine itself has none, and
// the card, and Storage, said that it was kept
test('a path named by a program outside an image is not said to be kept', async function () {
    const outside = Object.assign({volumes: [':/app/data']}, TASKS);
    assert.deepStrictEqual(await card_of(outside), {lines: ['its files stay in /home/user/projects/tasks'], warn: '/app/data is not kept: kept paths work only in an image'});

    const services = [outside, Object.assign({}, outside, {name: 'inside', image: 'node:26-alpine', publish: {host: 'inside.localhost', port: 4101}})];
    const config = config_from_json({remotes: [{name: 'laptop', token: 'a'.repeat(32)}], services}, __dirname);
    assert.deepStrictEqual(volumes_of_app({services: config.services}).map(v => [v.name, v.used_by.map(vv => vv.service)]), [['data/inside/app-data', ['inside']]]);
});

test('an app folder keeps its data/ through a new version, as before', async function () {
    const app = Object.assign({}, TASKS, {command: 'bin/run'});
    assert.deepStrictEqual((await card_of(app)).lines, ['keeps /home/user/projects/tasks/data/ through a new version', 'data/logs/ stays on the machine: no Logline is set']);
});

// The closed card Storage and secrets of a service, by the page's own code: its lines and what
// it warns of. `folder` is the one the status names (view_from_service)
async function card_of(entry, folder)
{
    const kept = ['./brought_from_forwards.js', './service_keeps_said.js'];
    const text = fs.readFileSync(path.join(PUBLIC, 'service_form.js'), 'utf8');
    const names = [];
    const values = [];
    for (const [, name, from] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(name);
        values.push(kept.includes(from) ? (await import(path.join(PUBLIC, from))).default : undefined);
    }
    const form = new Function(...names, `'use strict';\n${text.replace(/^import .*$/gm, '').replace(/^export default (\w+);$/m, 'return $1;')}`)(...values);
    const vm = {original: JSON.parse(JSON.stringify(entry)), names: [], remotes: REMOTES, tied: [], stands: 'up', runs_in: (folder === undefined) ? null : folder};
    for (const [name, read] of Object.entries(form.computed)) {
        Object.defineProperty(vm, name, {get: () => read.call(vm)});
    }
    Object.assign(vm, form.methods, form.data.call(vm));
    const {lines, warn} = vm.summary_of('keep', vm.model);
    return {lines, warn};
}
