const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

// "1 do not answer" stood under Services with one of them down
test('a tile counts what is down in words: one does not answer, two do not', async function () {
    const health_pane = (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'health_pane.js'))).default;
    function notes(...states) {
        const rows = states.map(v => ({state: v, checks: []}));
        const pane = component_drive(health_pane, {state: {health: {areas: [{key: 'services', rows}, {key: 'forwards', rows}]}}});
        return pane.tiles.filter(v => ['Services', 'Forwards'].includes(v.label)).map(v => v.note);
    }
    assert.deepStrictEqual(notes('ok', 'ok'), ['all answer', 'all listen']);
    assert.deepStrictEqual(notes('ok', 'bad'), ['1 does not answer', '1 does not listen']);
    assert.deepStrictEqual(notes('bad', 'bad', 'ok'), ['2 do not answer', '2 do not listen']);
});
