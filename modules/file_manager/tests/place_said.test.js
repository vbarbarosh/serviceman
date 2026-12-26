const assert = require('assert');
const test = require('node:test');

const SERVER = {title: 'Home server', online: true};
const VPS = {title: 'VPS', online: false};

test('what is to be known of the place asked for is said before the copy or the move', async function () {
    const place_said = (await import('../ui/place_said.js')).default;
    for (const [is, target, text, stops] of [
        ['none', SERVER, 'There is no /srv/new on Home server: the copy makes it.', false],
        ['file', SERVER, '/srv/new on Home server is a file: pick a folder.', true],
        ['closed', SERVER, '/srv/new on Home server cannot be read: permission denied.', false],
        ['none', VPS, 'VPS is not connected now: the copy begins once it is back.', false],
        ['none', null, 'There is no /srv/new: make it first, with New folder.', true],
        ['file', null, '/srv/new is a file: pick a folder.', true],
        ['closed', null, '/srv/new cannot be read: permission denied.', false],
    ]) {
        assert.deepStrictEqual(place_said({path: '/srv/new', is, why: (is === 'closed') ? 'permission denied' : ''}, target), {text, stops}, `${is} ${JSON.stringify(target)}`);
    }
});

test('a folder that is there, or not known yet, is not spoken of', async function () {
    const place_said = (await import('../ui/place_said.js')).default;
    for (const is of ['dir', '']) {
        assert.strictEqual(place_said({path: '/srv', is, why: ''}, SERVER), null);
        assert.strictEqual(place_said({path: '/srv', is, why: ''}, null), null);
    }
});
