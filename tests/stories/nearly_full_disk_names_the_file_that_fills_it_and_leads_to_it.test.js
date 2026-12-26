const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const MB = 1024*1024;
const LOG_BYTES = 40*MB;

// See nearly_full_disk_names_the_file_that_fills_it_and_leads_to_it.md.
describe('Nearly full disk names the file that fills it and leads to it | stories', function () {

    it('names the log that fills the disk, opens Files on it, and knows it is gone', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');

        // Her disk, small here: a log that grew since spring, beside what takes little
        const top = path.join(rig.dir, 'srv');
        const logs = path.join(top, 'shop', 'logs');
        fs.mkdirSync(path.join(logs, 'old'), {recursive: true});
        fs.mkdirSync(path.join(top, 'backup'));
        fs.writeFileSync(path.join(logs, 'app.log'), crypto.randomBytes(LOG_BYTES));
        fs.writeFileSync(path.join(logs, 'old', 'app.log.1'), crypto.randomBytes(5*MB));
        fs.writeFileSync(path.join(top, 'backup', 'shop.tar'), crypto.randomBytes(10*MB));
        for (let i = 0; i < 12; i++) {
            fs.writeFileSync(path.join(logs, `cron-${i}.log`), 'nothing to do\n');
        }
        async function space_in(folder, again) {
            const answer = await rig.call('GET', `/api/v1/remotes/vps1/disks/usage?path=${encodeURIComponent(folder)}${again ? '&again=1' : ''}`);
            assert.strictEqual(answer.status, 200, JSON.stringify(answer.body));
            return answer.body;
        }

        // What takes the space: the biggest folder, the biggest in it, and the log by its name
        const disk = await space_in(top, true);
        assert.deepStrictEqual(disk.folders.map(v => path.basename(v.path)), ['shop', 'backup']);
        const shop = await space_in(path.join(top, 'shop'), false);
        assert.deepStrictEqual(shop.folders.map(v => path.basename(v.path)), ['logs']);
        const found = await space_in(logs, false);
        assert.deepStrictEqual(found.files_named.map(v => v.name), ['app.log']);
        assert.ok(found.files_named[0].size >= LOG_BYTES, 'with the room it takes');
        assert.ok(found.files_named[0].size > found.folders[0].size, 'more than the folder beside it');
        assert.strictEqual(found.files_rest.count, 12, 'the small ones together');

        // The click: Files at the address of the file, and there it is to be deleted
        const log = path.join(logs, 'app.log');
        const opened = await rig.call('GET', `/remotes/vps1/files?path=${encodeURIComponent(log)}`);
        assert.strictEqual(opened.status, 200);
        const listed = await rig.call('GET', `/api/v1/remotes/vps1/fs?path=${encodeURIComponent(logs)}`);
        assert.ok(listed.body.items.some(v => (v.name === 'app.log')));
        const deleted = await rig.call('POST', '/api/v1/remotes/vps1/fs/delete', {path: log});
        assert.strictEqual(deleted.status, 200, JSON.stringify(deleted.body));

        // Back: the same count, which knows that much is gone
        const back = await space_in(logs, false);
        assert.strictEqual(back.total, found.total, 'counted once');
        assert.deepStrictEqual(back.files_named, []);
        assert.ok(back.files_gone >= LOG_BYTES, `gone since the count: ${back.files_gone}`);

        // Refresh
        const again = await space_in(top, true);
        assert.ok(again.total <= (disk.total - LOG_BYTES), `${again.total} of ${disk.total}`);
        assert.deepStrictEqual(again.folders.map(v => path.basename(v.path)), ['backup', 'shop'], 'and the backup is now the biggest');
    });
});
