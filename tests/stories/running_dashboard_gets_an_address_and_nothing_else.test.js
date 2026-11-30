const assert = require('assert');
const fs = require('fs');
const http = require('http');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

// See running_dashboard_gets_an_address_and_nothing_else.md.
describe('Running dashboard gets an address and nothing else | stories', function () {

    it('is answered at its name, nothing is started for it, and its address outlives it', async function (t) {
        // Dan's dashboard, up before serviceman knows of it; 3000 in the story, any port here
        const dashboard = http.createServer(function (req, res) {
            res.end(`the dashboard at ${req.headers.host}${req.url}\n`);
        });
        await new Promise(v => dashboard.listen(0, '127.0.0.1', v));
        const port = dashboard.address().port;
        t.after(function () {
            dashboard.close();
        });
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            services: [],
        });

        const added = await rig.call('POST', '/api/v1/services', {service: {
            name: 'dashboard',
            type: 'external',
            upstream: `127.0.0.1:${port}`,
            publish: {host: 'dashboard.localhost'},
        }});
        assert.strictEqual(added.status, 200, JSON.stringify(added.body));

        const answer = await rig.visit('dashboard.localhost', '/panels');
        assert.strictEqual(answer.status, 200);
        assert.strictEqual(answer.body, 'the dashboard at dashboard.localhost/panels\n');
        assert.strictEqual((await status_of(rig, 'dashboard')).phase, 'running', 'up, because Dan keeps it up');

        const started = await rig.call('POST', '/api/v1/services/dashboard/start');
        assert.strictEqual(started.status, 400);
        assert.match(started.body.error, /runs somewhere else; serviceman gives it an address, nothing more/);
        assert.strictEqual(fs.existsSync(process.env.SERVICEMAN_TEST_STATE), false, 'no docker was asked for it');
        assert.ok(rig.lines.every(v => /\[(service_start|program_start)/.test(v) === false), 'nothing was started');

        // It goes down: the address stays, and says the dashboard does not answer
        dashboard.close();
        dashboard.closeAllConnections();
        const gone = await rig.visit('dashboard.localhost', '/panels');
        assert.strictEqual(gone.status, 502);
        assert.strictEqual((await status_of(rig, 'dashboard')).phase, 'running', 'serviceman cannot bring it back, so it never says it stopped it');

        // Dan brings it back his way, on its port: the same address answers again
        const back = http.createServer(function (req, res) {
            res.end(`the dashboard, back, at ${req.headers.host}${req.url}\n`);
        });
        await new Promise(v => back.listen(port, '127.0.0.1', v));
        t.after(function () {
            back.close();
        });
        const again = await rig.visit('dashboard.localhost', '/panels');
        assert.strictEqual(again.status, 200);
        assert.strictEqual(again.body, 'the dashboard, back, at dashboard.localhost/panels\n');
    });

});

// One service as the page's Status reads it
async function status_of(rig, name)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === name);
}
