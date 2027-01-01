const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const test = require('node:test');

const MB = 1024*1024;
const TOKENS = {laptop: 'a'.repeat(32), vps1: 'b'.repeat(32)};

// See copy_that_does_not_fit_asks_and_brings_what_fits.md.
test('films that do not fit on the VPS are asked about, and those that do arrive whole', async function (t) {
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    });
    const [here, there] = ['films', 'vps'].map(v => path.join(rig.dir, v));
    rig.machine_start({token: TOKENS.laptop});
    rig.machine_start({token: TOKENS.vps1, env: {NODE_OPTIONS: `--require ${path.join(__dirname, '..', 'disk_small.js')}`, SERVICEMAN_TEST_DISK: String(100*MB), SERVICEMAN_TEST_DISK_DIR: there}});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both machines dial in');

    // Small here, where his are 80 GB: four of 30 MB, and the one beside them
    fs.mkdirSync(path.join(here, 'watched'), {recursive: true});
    for (const name of ['a', 'b', 'c', 'd']) {
        fs.writeFileSync(path.join(here, 'watched', `${name}.mkv`), crypto.randomBytes(30*MB));
    }
    fs.writeFileSync(path.join(here, 'short.mkv'), crypto.randomBytes(5*MB));

    async function copies() {
        return (await rig.call('GET', '/api/v1/transfers')).body.items;
    }

    const ask = {from: {disk: 'laptop', dir: here, names: ['watched', 'short.mkv']}, to: {disk: 'vps1', dir: there}};
    assert.strictEqual((await rig.call('POST', '/api/v1/transfers', ask)).status, 200);
    await rig.until(async () => (await copies()).every(v => v.phase === 'asks'), 'the page asks');
    const [first, second] = await copies();
    assert.deepStrictEqual([first.batch, first.short.bytes_free, first.short.bytes, first.short.files], [second.batch, 100*MB, 125*MB + 4096, 5], 'one question for all he ticked, a block of the disk for their folder in it');
    assert.deepStrictEqual([first.short.fit_files, first.short.fit_bytes], [4, 95*MB]);
    assert.strictEqual(fs.existsSync(there), false, 'nothing has gone yet');

    assert.strictEqual((await rig.call('POST', `/api/v1/transfers/${first.id}/fit`, {})).status, 200);
    await rig.until(async () => (await copies()).every(v => ['ok', 'error'].includes(v.phase)), 'the copies are over');
    assert.deepStrictEqual((await copies()).map(v => [v.name, v.phase, v.said]), [['watched', 'ok', '1 file skipped: no space'], ['short.mkv', 'ok', '']]);
    assert.deepStrictEqual((await copies())[0].left.names, [{path: 'd.mkv', said: 'no room for it'}]);
    assert.deepStrictEqual(fs.readdirSync(there, {recursive: true}).sort(), ['short.mkv', 'watched', 'watched/a.mkv', 'watched/b.mkv', 'watched/c.mkv']);
    assert.ok(fs.readFileSync(path.join(here, 'watched', 'c.mkv')).equals(fs.readFileSync(path.join(there, 'watched', 'c.mkv'))));

    // The other button: a copy of the one left, with 5 MB free, and nothing of it goes
    await rig.call('POST', '/api/v1/transfers/clear', {});
    await rig.call('POST', '/api/v1/transfers', {from: {disk: 'laptop', dir: path.join(here, 'watched'), names: ['d.mkv']}, to: {disk: 'vps1', dir: there}});
    await rig.until(async () => (await copies()).some(v => v.phase === 'asks'), 'the page asks again');
    const [last] = await copies();
    assert.strictEqual(last.short.fit_files, 0);
    assert.strictEqual((await rig.call('POST', `/api/v1/transfers/${last.id}/cancel`, {})).status, 200);
    assert.deepStrictEqual([(await copies())[0].phase, fs.existsSync(path.join(there, 'd.mkv'))], ['cancelled', false]);
});
