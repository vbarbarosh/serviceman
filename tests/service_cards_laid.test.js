const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const APP = {name: 'notes', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/notes', env: {MODE: 'plain', SIZE: 'a4', LANG: 'en'}, publish: {host: 'notes.localhost', port: 8080}};
const BESIDE = ['doors', 'github', 'script'];

test('what runs and when are on the left, its variables on the right, and what holds nothing is a line under both', async function () {
    assert.deepStrictEqual(await laid_of(APP, {beside: BESIDE}), [['runs', 'policy'], ['env', 'address', 'name'], ['keep', 'ports', 'doors', 'github', 'script']]);
});

test('each kind has the cards it can use, and no other', async function () {
    const image = {name: 'grafana', type: 'docker', remote: 'vps1', image: 'grafana/grafana', publish: {host: 'grafana.localhost', port: 3000}};
    assert.deepStrictEqual(await laid_of(image, {beside: ['doors']}), [['runs', 'policy'], ['env', 'address', 'name'], ['scale', 'keep', 'doors']]);
    const {image: _, ...folder} = Object.assign({}, image, {cwd: '/srv/grafana'});
    assert.deepStrictEqual(await laid_of(folder, {}), [['runs', 'policy'], ['address', 'name'], []], 'its compose file holds the rest');
    const running = {name: 'router', type: 'external', upstream: '192.0.2.1:80', publish: {host: 'router.localhost'}};
    assert.deepStrictEqual(await laid_of(running, {}), [['runs'], ['address', 'name'], []]);
    const files = {name: 'games', type: 'files', publish: {host: 'games.localhost'}, github: 'https://github.com/you/games'};
    assert.deepStrictEqual(await laid_of(files, {beside: ['doors', 'github']}), [['runs', 'name'], ['address', 'github'], ['doors']]);
});

test('a card that holds something goes on the side that is shorter by then', async function () {
    const image = {name: 'grafana', type: 'docker', remote: 'vps1', image: 'grafana/grafana', publish: {host: 'grafana.localhost', port: 3000}, volumes: [':/data', ':/cache'], policy: {instances: {max: 4}}};
    assert.deepStrictEqual(await laid_of(image, {}), [['runs', 'policy', 'keep'], ['env', 'address', 'name', 'scale'], []]);

    // A command of forty lines, and sixteen variables
    const stored = Object.assign({}, APP, {volumes: ['/srv/notes/data:/app/data']});
    assert.deepStrictEqual(await laid_of(stored, {}), [['runs', 'policy', 'keep'], ['env', 'address', 'name'], ['ports']]);
    assert.deepStrictEqual(await laid_of(stored, {lines: 40}), [['runs', 'policy'], ['env', 'address', 'name', 'keep'], ['ports']]);
    const many = Object.assign({}, APP, {env: Object.fromEntries(Array.from({length: 16}, (_, i) => [`OPTION_${i}`, 'x']))});
    assert.deepStrictEqual(await laid_of(many, {}), [['runs', 'policy', 'address', 'name'], ['env'], ['keep', 'ports']]);
    assert.deepStrictEqual(await laid_of(APP, {picked: 9}), [['runs', 'policy', 'address'], ['env', 'name'], ['keep', 'ports']], 'those filled from its Data tab are rows too');
});

// The cards of each place, for a service as its Settings have it
async function laid_of(entry, about)
{
    const service_cards_laid = (await import(path.join(PUBLIC, 'service_cards_laid.js'))).default;
    const {model} = component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, names: [], remotes: [], tied: [], stands: 'up'});
    const laid = service_cards_laid(model, Object.assign({lines: 1, picked: 0, beside: []}, about));
    assert.deepStrictEqual(laid.map(v => v.key), ['left', 'right', 'rest']);
    return laid.map(v => v.cards);
}
