const assert = require('assert');
const component_drive = require('../component_drive');
const component_from_file = require('../component_from_file');
const fetch_host = require('../fetch_host');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

// See page_of_files_says_who_came_and_which_link_leads_nowhere.md.
describe('Page of files says who came and which link leads nowhere | stories', function () {

    it('has a line for each visit, the link that leads nowhere with the page it is on, and keeps them', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            services: [{name: 'choir', type: 'files', publish: {host: 'choir.localhost'}}],
        });
        page_calls_to(t, rig);
        assert.strictEqual((await folder_send(rig, ['index.html', 'concerts.html'])).status, 200);
        const {services} = (await rig.call('GET', '/api/v1/status')).body;
        const service_logs = await component_from_file('serviceman.js', 'service_logs');
        const tab = component_drive(service_logs, {view: services[0], logline: null, remotes: [], $refs: {}, $nextTick: v => v()});

        // The singers come
        assert.strictEqual(await visit(rig, '/'), 200);
        assert.strictEqual(await visit(rig, '/concerts.html', '/'), 200);
        assert.strictEqual(await visit(rig, '/poster.pdf', '/concerts.html'), 404);
        assert.deepStrictEqual(await lines_of(rig, tab, 4), [
            ['', 'app_files_put made=false files=2 bytes=8'],
            ['', '200 GET / <took> 127.0.0.1'],
            ['', '200 GET /concerts.html <took> 127.0.0.1 from /'],
            ['line-warn', '404 GET /poster.pdf <took> 127.0.0.1 from /concerts.html'],
        ]);

        // The poster is put in
        assert.strictEqual((await folder_send(rig, ['index.html', 'concerts.html', 'poster.pdf'])).status, 200);
        assert.strictEqual(await visit(rig, '/poster.pdf', '/concerts.html'), 200);
        assert.deepStrictEqual((await lines_of(rig, tab, 6)).slice(4), [
            ['', 'app_files_put made=false files=3 bytes=12'],
            ['', '200 GET /poster.pdf <took> 127.0.0.1 from /concerts.html'],
        ]);

        await rig.serviceman_stop();
        await rig.serviceman_start();
        tab.rows = null;
        assert.strictEqual((await lines_of(rig, tab, 6)).length, 6);
    });

});

// The folder of the page sent whole, as New version, a folder… sends it
async function folder_send(rig, names)
{
    const body = zip_bytes(names.map(v => ({name: v, bytes: Buffer.from('page')})));
    return await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/apps/choir', body});
}

// A singer's visit, from the page of the same address its link is on; the answer's status
async function visit(rig, address, from)
{
    const headers = (from === undefined) ? {} : {referer: `http://choir.localhost:${rig.port}${from}`};
    return (await fetch_host({port: rig.port, host: 'choir.localhost', path: address, token: null, headers})).status;
}

// The rows of the tab once there are as many, as it reads them again every few seconds
async function lines_of(rig, tab, count)
{
    async function read() {
        await tab.read();
        assert.strictEqual(tab.error, '');
        return tab.rows.length >= count;
    }
    await rig.until(read, `${count} lines`);
    return tab.rows.map(v => [v.kind, v.text.replace(/\d+\.\d{3}s/, '<took>')]);
}

// What the page asks of its own address goes to the story's serviceman
function page_calls_to(t, rig)
{
    t.mock.method(globalThis, 'fetch', async function (url) {
        const answer = await rig.call('GET', url);
        return new Response(JSON.stringify(answer.body), {status: answer.status});
    });
}
