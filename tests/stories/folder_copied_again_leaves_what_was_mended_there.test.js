const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See folder_copied_again_leaves_what_was_mended_there.md.
describe('A folder copied again leaves what was mended there | stories', function () {

    it('says what is there and which is newer, copies the rest, and leaves the mended plan', async function (t) {
        const remotes = ['laptop', 'server'].map(v => ({name: v, token: crypto.randomBytes(16).toString('hex')}));
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes,
            services: [],
        });
        for (const remote of remotes) {
            rig.machine_start({token: remote.token});
        }
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both dial in');

        // Both machines are this computer here, a folder of the story for each
        const here = path.join(rig.dir, 'laptop');
        const there = path.join(rig.dir, 'server');
        file_put(path.join(here, 'trip', 'plan.md'), 'Thursday: the museum', '2026-12-18T10:00:00Z');
        file_put(path.join(here, 'trip', 'tickets.pdf'), 'two seats', '2026-12-18T10:05:00Z');
        const names = ['trip'];
        const from = {disk: 'laptop', dir: here, names};
        const to = {disk: 'server', dir: there};
        fs.mkdirSync(there);
        await copied(rig, {from: {disk: 'laptop', path: path.join(here, 'trip')}, to});

        // The week after: the plan mended on the server, the photos put in on the laptop
        file_put(path.join(there, 'trip', 'plan.md'), 'Friday: the museum', '2026-12-24T21:30:00Z');
        for (let i = 1; i <= 10; i++) {
            file_put(path.join(here, 'trip', 'photos', `photo ${i}.jpg`), `photo ${i}`, '2026-12-23T12:00:00Z');
        }

        // What the page asks before the copy, and the words it says it in
        const there_said = (await import('../../modules/file_manager/ui/there_said.js')).default;
        const asked = (await rig.call('POST', '/api/v1/transfers/there', {from, to})).body;
        assert.deepStrictEqual(there_said(asked), {
            text: '2 of the 12 files are there already, 1 of them newer than the copy.',
            rest: 'Copy the other 10',
            over: 'Write over the 2 too',
        });
        assert.deepStrictEqual(asked.names.map(v => [v.path, v.standing, v.size, new Date(v.mtime_ms).toISOString(), new Date(v.from.mtime_ms).toISOString()]), [
            ['trip/plan.md', 'newer', 18, '2026-12-24T21:30:00.000Z', '2026-12-18T10:00:00.000Z'],
            ['trip/tickets.pdf', 'same', 9, '2026-12-18T10:05:00.000Z', '2026-12-18T10:05:00.000Z'],
        ]);
        assert.deepStrictEqual(fs.readdirSync(path.join(there, 'trip')).sort(), ['plan.md', 'tickets.pdf'], 'nothing went while it was asked');

        // Copy the other 10
        const copy = await copied(rig, {from: {disk: 'laptop', path: path.join(here, 'trip')}, to, there: 'keep'});
        assert.deepStrictEqual([copy.files_done, copy.kept], [10, 2]);
        assert.strictEqual(fs.readdirSync(path.join(there, 'trip', 'photos')).length, 10);
        assert.strictEqual(fs.readFileSync(path.join(there, 'trip', 'plan.md'), 'utf8'), 'Friday: the museum');

        // The same folder once more: all of it is there, and to ask changes nothing
        const again = (await rig.call('POST', '/api/v1/transfers/there', {from, to})).body;
        assert.deepStrictEqual(there_said(again), {
            text: 'All 12 files are there already, 1 of them newer than the copy.',
            rest: '',
            over: 'Write over all 12',
        });
        assert.strictEqual(fs.readFileSync(path.join(there, 'trip', 'plan.md'), 'utf8'), 'Friday: the museum');
    });

});

function file_put(file, text, date)
{
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, text);
    fs.utimesSync(file, new Date(date), new Date(date));
}

// One copy asked for as the page asks, and waited for
async function copied(rig, body)
{
    const made = await rig.call('POST', '/api/v1/transfers', body);
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    let item = null;
    await rig.until(async function () {
        item = (await rig.call('GET', '/api/v1/transfers')).body.items.find(v => v.id === made.body.id);
        return ['ok', 'error'].includes(item.phase);
    }, 'the folder is copied', 30000);
    assert.deepStrictEqual([item.phase, item.said], ['ok', '']);
    return item;
}
