const assert = require('assert');
const test = require('node:test');

const SERVER = {title: 'Home server', online: true};
const VPS = {title: 'VPS', online: false};

test('what is to be known of the place asked for is said before the copy or the move', async function () {
    const place_said = (await import('../ui/place_said.js')).default;
    for (const [is, target, text, stops] of [
        ['none', SERVER, 'New folder', false],
        ['file', SERVER, 'Not a folder', true],
        ['closed', SERVER, 'Failed to read /srv/new on Home server: permission denied', false],
        ['none', VPS, 'Queued until VPS is online', false],
        ['none', null, 'Not found: /srv/new', true],
        ['file', null, 'Not a folder', true],
        ['closed', null, 'Failed to read /srv/new: permission denied', false],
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
