const assert = require('assert');
const path = require('path');
const test = require('node:test');

const REMOTES = [
    {name: 'vps1', title: 'VPS in Frankfurt', logline: {logs: 'all'}},
    {name: 'desktop', title: null, logline: {logs: 'off'}},
];

test('with no line in Logline, the Logs tab says why, and names only what would bring them', async function () {
    const logline_none_said = (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'logline_none_said.js'))).default;
    function said(more) {
        return logline_none_said(Object.assign({name: 'shop', title: 'My shop', type: 'docker', app_folder: null, remotes: ['vps1']}, more), REMOTES);
    }
    assert.strictEqual(said({}), 'No lines in Logline');
    assert.strictEqual(said({remotes: ['vps1', 'desktop']}), 'desktop: logs are off');
    assert.strictEqual(said({type: 'shell', app_folder: 'services/shop', remotes: ['desktop']}), 'desktop: logs are off', 'an app folder writes its logs where the machine reads them');
    assert.strictEqual(said({type: 'shell', remotes: ['desktop']}), 'No lines in Logline', 'what a plain program prints is not sent from its machine, on or off');
    assert.strictEqual(said({remotes: ['gone']}), 'No lines in Logline', 'a machine no longer there');
});
