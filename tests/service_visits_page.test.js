const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const LOGLINE = {viewer: '/logline/viewer/'};
const MAP = {name: 'holiday-map', title: 'Holiday map', type: 'files', remotes: []};
const AGENCY = {name: 'agency', title: null, type: 'external', remotes: ['laptop']};
const CRM = {name: 'crm', title: null, type: 'shell', app_folder: null, remotes: ['laptop'], said: ['crm: ready']};
const AT = new Date(2026, 11, 29, 12, 27, 22, 475).getTime();

// What an app already running writes itself is in Logline once a machine reads a folder of its log
// under its name: its Logs tab has that then, as a program's has
test('the visits are the Logs tab of a service whose own lines Logline has not', async function (t) {
    window_mocked(t);
    const service_logs = await component_from_file('serviceman.js', 'service_logs');
    function shown(view, {logline = LOGLINE, logs = 'all', dirs = [], on = 'laptop'}) {
        const tab = component_drive(service_logs, {view, logline, remotes: [{name: 'vps1', logline: {logs: 'off', dirs: []}}, {name: on, logline: {logs, dirs}}]});
        return tab.visits ? 'visits' : ((tab.url === null) ? 'Logline is not set' : 'Logline');
    }
    const its_log = [{path: '~/agency/data/logs', service: 'agency'}];
    assert.strictEqual(shown(MAP, {}), 'visits');
    assert.strictEqual(shown(MAP, {dirs: [{path: '~/logs', service: 'holiday-map'}]}), 'visits', 'it writes none, whatever has its name');
    assert.strictEqual(shown(AGENCY, {}), 'visits');
    assert.strictEqual(shown(AGENCY, {dirs: its_log}), 'Logline');
    assert.strictEqual(shown(AGENCY, {dirs: [{path: '~/logs/agency/*.log', service: ''}]}), 'Logline', 'a folder is of the service it is named after');
    assert.strictEqual(shown(AGENCY, {dirs: [{path: '~/agency', service: 'notes'}]}), 'visits');
    assert.strictEqual(shown(AGENCY, {dirs: its_log, on: 'desktop'}), 'visits', 'another machine\'s');
    assert.strictEqual(shown(Object.assign({}, AGENCY, {remotes: []}), {dirs: its_log, on: 'desktop'}), 'Logline', 'named by no machine, it is found by its name');
    assert.strictEqual(shown(AGENCY, {dirs: its_log, logs: 'off'}), 'visits', 'the machine sends nothing');
    assert.strictEqual(shown(AGENCY, {dirs: its_log, logline: null}), 'visits');
    assert.strictEqual(shown(CRM, {}), 'Logline');
    assert.strictEqual(shown(CRM, {logline: null}), 'Logline is not set');
});

test('a visit is a row, red when it failed and amber when it was refused, with nothing of Logline', async function (t) {
    const tab = await tab_drawn(t, MAP, {total: 3, rows: [
        {time_ms: AT, line: '200 GET /error.html 0.002s 192.0.2.7'},
        {time_ms: AT + 1000, line: '404 GET /old.png 0.001s 192.0.2.7 from /error.html', severity: 'WARN'},
        {time_ms: AT + 2000, line: '502 GET /warn 0.001s 192.0.2.7 · connect ECONNREFUSED 127.0.0.1:8081', severity: 'ERROR'},
    ]});
    assert.deepStrictEqual(tab.edges, ['', 'line-warn', 'line-error'], 'by the answer, not by a word of the address');
    assert.ok(tab.text.includes('live 3 lines · the last 24 hours'));
    assert.ok(tab.text.includes('12:27:23.475 404 GET /old.png 0.001s 192.0.2.7 from /error.html'));
    assert.ok(tab.text.endsWith('3 lines from the last 24 hours, as serviceman’s own log has them · a red edge: it failed, 5xx · an amber one: not found or refused, 4xx '));
    assert.ok(tab.text.includes('Logline') === false, tab.text);
});

test('with no visit it says so, and what will be there; a find that finds nothing says what was looked for', async function (t) {
    const {text} = await tab_drawn(t, MAP, {});
    assert.ok(text.endsWith(' Nobody has reached Holiday map in the last 24 hours. Each visit is a line here: the answer, what was asked for, how long it took and who asked. '));
    assert.ok(text.includes('Logline') === false, text);
    assert.ok((await tab_drawn(t, AGENCY, {find: ' /old ', labels: [{name: 'status', value: '404'}]})).text.endsWith(' No line of the last 24 hours holds “/old” and has status 404. '));
    assert.ok((await tab_drawn(t, AGENCY, {rows: null})).text.endsWith(' reading its lines from serviceman’s own log… '));
    const failed = await tab_drawn(t, AGENCY, {rows: null, error: 'serviceman writes no log file'});
    assert.ok(failed.text.includes(' serviceman writes no log file '));
});

test('a program\'s tab is Logline\'s, as it was', async function (t) {
    const tab = await tab_drawn(t, CRM, {total: 1, rows: [{time_ms: AT, line: 'an error of its own'}]});
    assert.deepStrictEqual(tab.edges, ['line-error']);
    assert.ok(tab.text.includes(' Open in Logline ↗ '));
    assert.ok(tab.text.includes(' Older lines in Logline ↗ '));
    assert.ok(tab.text.endsWith('1 line from the last 24 hours, as crm wrote them · pink: its stderr · a red or amber edge: “error” or “warn” in the line '));
});

test('the tab asks for the visits where it shows them, and for no more than it did elsewhere', async function (t) {
    window_mocked(t);
    const service_logs = await component_from_file('serviceman.js', 'service_logs');
    const asks = [];
    t.mock.method(globalThis, 'fetch', async function (url) {
        asks.push(url);
        return new Response(JSON.stringify({total: 1, lines: [{time_ms: AT, line: '200 GET /error.html', label_set: 0}], label_sets: [{}]}), {status: 200});
    });
    const edges = [];
    for (const view of [MAP, CRM]) {
        const tab = component_drive(service_logs, {view, logline: LOGLINE, remotes: [], $refs: {}, $nextTick: v => v()});
        tab.labels = [{name: 'status', value: '404'}];
        service_logs.mounted.call(tab);
        service_logs.unmounted.call(tab);
        while (tab.asking) {
            await new Promise(setImmediate);
        }
        edges.push(tab.rows[0].kind);
    }
    assert.deepStrictEqual(asks, ['/api/v1/services/holiday-map/lines?find=&visits=1&label=status%3A404', '/api/v1/services/crm/lines?find=&label=status%3A404']);
    assert.deepStrictEqual(edges, ['', 'line-error'], 'a word of an address is no error, one of what a program prints is');
});

test('every kind of service opens on its Overview, and has the tabs it has something for', async function (t) {
    window_mocked(t);
    const service_page = await component_from_file('serviceman.js', 'service_page');
    function page_of(view, tab) {
        const page = component_drive(service_page, {view, tab, logline: LOGLINE, remotes: []});
        return [page.tabs.map(v => v.key).join(' '), page.tab_now];
    }
    assert.deepStrictEqual(page_of(MAP, 'overview'), ['overview logs', 'overview']);
    assert.deepStrictEqual(page_of(MAP, 'shell'), ['overview logs', 'overview'], 'a page has no machine to open a terminal on');
    assert.deepStrictEqual(page_of(CRM, 'overview'), ['overview logs files shell', 'overview']);
    assert.deepStrictEqual(page_of(CRM, 'logs'), ['overview logs files shell', 'logs']);
});

// An empty tab with "Logline is not set" on it was all there was, with the lines serviceman itself
// keeps on another tab
test('with no Logline set the Logs tab shows its newest lines, and where to say where Logline is', async function (t) {
    window_mocked(t);
    const service_logs = await component_from_file('serviceman.js', 'service_logs');
    function drawn(view) {
        return renderToString(createSSRApp(service_logs, {view, logline: null, remotes: [], theme: 'dark'}));
    }
    const html = await drawn(CRM);
    assert.match(html, /Its newest lines[^]*<pre[^>]*>crm: ready<\/pre>/);
    assert.match(html, /Logline is not set[^]*<a[^>]* href="\/logline\/where"[^>]*>Say where it is<\/a>/);
    assert.match(await drawn(Object.assign({}, CRM, {said: []})), /No lines yet: what it prints shows here\./);
});

// The Logs tab of a service as the page draws it, `given` its data once it read: {text, edges}
async function tab_drawn(t, view, given)
{
    window_mocked(t);
    const service_logs = await component_from_file('serviceman.js', 'service_logs');
    const line_row = (await import(path.join(PUBLIC, 'line_row.js'))).default;
    const data = Object.assign(service_logs.data(), {rows: []}, given);
    if (data.rows !== null) {
        data.rows = data.rows.map(v => line_row(v, [], view !== CRM));
    }
    const html = await renderToString(createSSRApp(Object.assign({}, service_logs, {data: () => data}), {view, logline: LOGLINE, remotes: [], theme: 'dark'}));
    return {
        text: html.replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
        edges: Array.from(html.matchAll(/<div class="(?:(line-\w+) )?line"/g), v => v[1] || ''),
    };
}

function window_mocked(t)
{
    globalThis.window = {location: {href: 'https://serviceman.example.com/'}};
    t.after(function () {
        delete globalThis.window;
    });
}
