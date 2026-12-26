const assert = require('assert');
const path = require('path');
const test = require('node:test');

const REMOTES = [
    {name: 'vps1', title: 'VPS in Frankfurt', logline: {logs: 'all'}},
    {name: 'desktop', title: null, logline: {logs: 'off'}},
];
const DAY = 'the last 24 hours';

test('with no line in Logline, the Logs tab says why, and names only what would bring them', async function () {
    const logline_none_said = (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'logline_none_said.js'))).default;
    function said(more) {
        return logline_none_said(Object.assign({name: 'shop', title: 'My shop', type: 'docker', app_folder: null, remotes: ['vps1']}, more), REMOTES, DAY);
    }
    assert.strictEqual(said({}), 'Logline has no line from My shop in the last 24 hours.');
    assert.strictEqual(said({title: null}), 'Logline has no line from shop in the last 24 hours.');
    assert.strictEqual(said({remotes: ['vps1', 'desktop']}), 'desktop sends no logs to Logline: its own Logs tab turns that on.');
    assert.strictEqual(said({type: 'shell', app_folder: 'services/shop', remotes: ['desktop']}), 'desktop sends no logs to Logline: its own Logs tab turns that on.', 'an app folder writes its logs where the machine reads them');
    assert.strictEqual(said({type: 'shell', remotes: ['desktop']}), 'Logline has no line from My shop in the last 24 hours.', 'what a plain program prints is not sent from its machine, on or off');
    assert.strictEqual(said({remotes: ['gone']}), 'Logline has no line from My shop in the last 24 hours.', 'a machine no longer there');
});
