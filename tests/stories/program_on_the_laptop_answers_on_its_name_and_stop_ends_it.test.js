const assert = require('assert');
const crypto = require('crypto');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// The app's dev server: a builder it starts and keeps, as `npm run watch` keeps webpack, and an
// answer on the port it is given; both of their pids are written in its folder
const WATCH_JS = `const child_process = require('child_process');
const fs = require('fs');
const http = require('http');
const builder = child_process.spawn(process.execPath, ['-e', 'setInterval(function () {}, 1000);'], {stdio: 'ignore'});
fs.writeFileSync('pids.json', JSON.stringify([process.pid, builder.pid]));
http.createServer(function (req, res) {
    res.end('the app at ' + req.headers.host + req.url + ' from ' + process.cwd() + '\\n');
}).listen(Number(process.argv[2]), '127.0.0.1');
`;

// See program_on_the_laptop_answers_on_its_name_and_stop_ends_it.md.
describe('Program on the laptop answers on its name and Stop ends it | stories', function () {

    it('starts in its folder at the first visit, and Stop ends it with its builder', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'laptop', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await status_of(rig, 'laptop', 'remotes')).phase === 'online', 'laptop dials in');
        const folder = path.join(rig.dir, 'app');
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, 'watch.js'), WATCH_JS);
        // 8080 in the story; a port free on the computer the test runs on here
        const port = await free_port();

        const added = await rig.call('POST', '/api/v1/services', {service: {
            name: 'app',
            type: 'shell',
            remote: 'laptop',
            command: `node watch.js ${port}`,
            cwd: folder,
            publish: {host: 'app.localhost', port},
        }});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));
        assert.strictEqual((await status_of(rig, 'app')).phase, 'stopped');

        const first = await rig.visit('app.localhost', '/');
        assert.strictEqual(first.status, 200);
        assert.strictEqual(first.body, `the app at app.localhost/ from ${folder}\n`);
        assert.strictEqual((await status_of(rig, 'app')).phase, 'running');
        const pids = JSON.parse(fs.readFileSync(path.join(folder, 'pids.json'), 'utf8'));
        assert.deepStrictEqual(pids.map(pid_runs), [true, true]);

        const stopped = await rig.call('POST', '/api/v1/services/app/stop');
        assert.strictEqual(stopped.status, 202, 'taken, the stop under way');
        await rig.until(async () => (await status_of(rig, 'app')).phase === 'stopped', 'app stops');
        await rig.until(() => pids.every(v => pid_runs(v) === false), 'the program and its builder end');
    });

});

// One service or machine as the page's Status reads it
async function status_of(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}

// Whether a process runs: there, and not a zombie left for its parent to reap
function pid_runs(pid)
{
    try {
        return (fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1][0] !== 'Z');
    }
    catch {
        return false;
    }
}
