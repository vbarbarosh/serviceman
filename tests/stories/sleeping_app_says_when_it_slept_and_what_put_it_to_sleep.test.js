const assert = require('assert');
const component_drive = require('../component_drive');
const component_from_file = require('../component_from_file');
const crypto = require('crypto');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const RE_TOOK = /\b\d+(?:\.\d)?(?:ms|s)\b/;

// See sleeping_app_says_when_it_slept_and_what_put_it_to_sleep.md.
describe('Sleeping app says when it slept and what put it to sleep | stories', function () {

    it('has a band for each run and each sleep, says why each run ended, and keeps them', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');

        // 8080 in the story; a port free on the computer the test runs on here
        const port = await free_port();
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'laptop', token}],
            services: [{
                name: 'plants',
                type: 'shell',
                remote: 'laptop',
                command: `node -e "require('http').createServer((q, s) => s.end('water the fern')).listen(${port}, '127.0.0.1')"`,
                publish: {host: 'plants.localhost', port},
                policy: {stop_after_idle: '3s'},
            }],
        });
        rig.machine_start({token});
        await rig.until(() => rig.lines.some(v => /\[remote_online\] remote=laptop /.test(v)), 'laptop dials in');
        page_calls_to(t, rig);
        const service_uptime = await component_from_file('service_uptime.js', 'service_uptime');
        const card = component_drive(service_uptime, {view: await view_of(rig)});

        // The first page of the morning; then nobody comes
        assert.strictEqual((await rig.visit('plants.localhost', '/')).body, 'water the fern');
        await phase_reached(rig, 'stopped');
        const idle = /service_stop_begin\] service=plants instance=1 reason="(idle for [^"]+)"/.exec(rig.lines.join('\n'))[1];
        const morning = [
            ['asleep', 'slept <took>'],
            ['starting', 'started in <took>'],
            ['running', `ran <took> · slept: ${idle}`],
            ['asleep', `asleep for <took> · ${idle}`],
        ];
        assert.deepStrictEqual((await bands_said(card)).slice(-4), morning);
        assert.match(card.summary, /^ran \d[^ ]* · 1 start, \d[^ ]*s$/);

        // Woken by the next visit, and stopped by him
        assert.strictEqual((await rig.visit('plants.localhost', '/')).status, 200);
        assert.strictEqual((await rig.call('POST', '/api/v1/services/plants/stop')).status, 202);
        await phase_reached(rig, 'stopped');
        const whole = morning.slice(0, 3).concat([
            ['asleep', `slept <took> · ${idle}`],
            ['starting', 'started in <took>'],
            ['running', 'ran <took> · stopped by hand'],
        ]);
        assert.deepStrictEqual((await bands_said(card)).slice(-7), whole.concat([['stopped', 'stopped by hand <took>']]));

        await rig.serviceman_stop();
        await rig.serviceman_start();
        await rig.until(() => rig.lines.some(v => /\[serviceman_begin\] /.test(v)), 'serviceman is up again');
        const after = await bands_said(card);
        assert.deepStrictEqual(after.slice(-9), whole.concat([
            ['stopped', 'stopped by hand <took>'],
            ['off', 'serviceman was off <took> · it was stopped'],
            ['stopped', 'stopped by hand <took>'],
        ]));

        // The same by hand
        const dir = path.join(rig.dir, 'data', 'logs');
        const log = fs.readdirSync(dir).sort().map(v => fs.readFileSync(path.join(dir, v), 'utf8')).join('');
        const found = Array.from(log.matchAll(/\]\[(service_(?:start|stop)_end_ok)\] [^\n]*service=plants /g)).map(v => v[1]);
        assert.deepStrictEqual(found, ['service_start_end_ok', 'service_stop_end_ok', 'service_start_end_ok', 'service_stop_end_ok']);
    });

});

async function view_of(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'plants');
}

async function phase_reached(rig, phase)
{
    await rig.until(async () => (await view_of(rig)).phase === phase, `plants is ${phase}`);
}

// What the box says of each band as the arrows walk the rows, how long it took left out:
// [state, words]. Begun before midnight, it is on two rows, and here on the first.
async function bands_said(card)
{
    const out = [];
    await card.load();
    assert.strictEqual(card.trouble, '');
    for (const [i, day] of card.days.entries()) {
        card.keydown_track({key: 'Home', preventDefault: function () {}}, i);
        for (const span of day.spans) {
            if (span.since >= day.since) {
                out.push([span.state, card.box.said.replace(RE_TOOK, '<took>')]);
            }
            card.keydown_track({key: 'ArrowRight', preventDefault: function () {}}, i);
        }
    }
    return out;
}

// What the page asks of its own address goes to the story's serviceman
function page_calls_to(t, rig)
{
    t.mock.method(globalThis, 'fetch', async function (url) {
        const answer = await rig.call('GET', url);
        return new Response(JSON.stringify(answer.body), {status: answer.status});
    });
}
