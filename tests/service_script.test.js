const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

const NOTES = {name: 'notes', remotes: ['vps1']};

test('the line that sends a new version is copied by a press, and stands with its tokens once it was', async function (t) {
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        asked.push([(options.method || 'GET'), address, options.body && JSON.parse(options.body)]);
        const item = {label: 'notes: new versions', services: ['notes'], used_at: null};
        return Response.json((options.method === 'POST') ? {item, token: 'made-once'} : {tokens: [item, {label: 'other', services: ['shop'], used_at: null}]});
    });
    globalThis.window = {location: {origin: 'http://serviceman.localhost:3001'}};
    t.after(() => delete globalThis.window);
    const card = component_drive(await component_from_file('service_script.js', 'service_script'), {view: NOTES});
    const copied = [];
    card.copy = async function (...args) {
        copied.push(args);
    };
    card.$nextTick = async function () {};
    card.$el = {scrollIntoView: v => copied.push(['in sight', v.block])};
    assert.strictEqual(card.open, false, 'one line, until it is asked for');
    await card.click_copy();
    assert.deepStrictEqual([card.open, copied], [true, [['line', 'curl -T notes.zip -H "Authorization: Bearer $TOKEN" http://serviceman.localhost:3001/api/v1/services/notes/zip'], ['in sight', 'nearest']]]);
    await card.make();
    assert.deepStrictEqual(asked[0], ['POST', '/api/v1/tokens', {label: 'notes: new versions', remotes: ['vps1'], rights: ['versions'], services: ['notes']}]);
    assert.match(card.made_line, /Bearer made-once"/);
    assert.deepStrictEqual([card.tokens.map(v => v.label), card.note], [['notes: new versions'], '']);
});
