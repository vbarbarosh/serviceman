const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const LOGLINE = {viewer: 'https://logline.example.com/'};

// The way from a service's Logs tab to the lines from before the ones it shows. The viewer opens
// at its range's end, so a range that ends with the first line shown goes on where the tab ends.
test('the viewer opens on the line the list begins with, and reads back from there', async function () {
    const link = await older_link_of();
    const before = Date.parse('2026-12-25T23:32:46.397Z');
    const url = link(LOGLINE, {name: 'api', remotes: ['vps1']}, {before, find: '', labels: []});
    assert.strictEqual(url.searchParams.get('until'), '2026-12-25T23:32:47.000Z', 'the viewer counts in whole seconds: this one to its end');
    assert.strictEqual(url.searchParams.get('since'), '2026-11-25T23:32:47.000Z', 'thirty days, as far as its own ranges go');
    assert.strictEqual(url.searchParams.has('range'), false, 'a range by name goes over these times');
    assert.strictEqual(url.searchParams.has('q'), false);
    assert.deepStrictEqual(url.searchParams.getAll('label'), ['service:api', 'service:serviceman-api', 'remote:vps1']);
});

test('what the list is narrowed to goes along: its find, and its labels', async function () {
    const link = await older_link_of();
    const labels = [{name: 'stream', value: 'stderr'}, {name: 'remote', value: 'vps2'}];
    const url = link(LOGLINE, {name: 'api', remotes: ['vps1', 'vps2']}, {before: Date.now(), find: 'timed out & closed', labels});
    assert.strictEqual(url.searchParams.get('q'), 'timed out & closed');

    // Two values of one label are either of them to the viewer: one picked here stands alone
    assert.deepStrictEqual(url.searchParams.getAll('label'), ['service:api', 'service:serviceman-api', 'stream:stderr', 'remote:vps2']);
});

test('no way there while Logline is not set', async function () {
    const {default: lines_older_link} = await import(path.join(PUBLIC, 'lines_older_link.js'));
    assert.strictEqual(lines_older_link(null, {name: 'api', remotes: []}, {before: Date.now(), find: '', labels: []}), null);
});

async function older_link_of()
{
    globalThis.window = {location: {href: 'http://serviceman.localhost:3001/services/api/logs'}};
    const {default: lines_older_link} = await import(path.join(PUBLIC, 'lines_older_link.js'));
    return function (...args) {
        return new URL(lines_older_link(...args));
    };
}
