const assert = require('assert');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const NOW = Date.parse('2027-01-01T12:00:00Z');

// A test that never ran, one that runs and one whose last run never began have measured nothing:
// one such row left the whole list undrawn
test('the list of load tests has what the last run of each measured, — for one that measured nothing', async function () {
    const pane = (await import(path.join(PUBLIC, 'load_tests_pane.js'))).default;
    const state = {
        now: NOW,
        services: [],
        remotes: [{name: 'laptop', title: '', phase: 'online'}],
        load_tests: ['done', 'slow', 'going', 'broken', 'new'].map(v => test_of(v)),
        load_test_runs: [
            run_of('done', {}),
            run_of('slow', {phase: 'failed', result: result_of({p95_ms: 5310, p95_passed: false})}),
            run_of('going', {phase: 'running', ended_at: null, result: null, live: {ms: 7600, vus: 20, done: 9120}}),
            run_of('broken', {phase: 'error', result: null, error: 'no such image'}),
        ],
    };
    const html = await renderToString(createSSRApp(pane, {state}));
    assert.deepStrictEqual(cells_of(html), [
        ['done', '18 ms', '1,340'],
        ['slow', '5,310 ms', '1,340'],
        ['going', '—', '—'],
        ['broken', '—', '—'],
        ['new', '—', '—'],
    ]);
});

function test_of(name)
{
    return {name, service: 'notes', remote: 'laptop', url: null, url_asked: 'http://notes.localhost/', vus: 20, duration: '30s', duration_ms: 30000, p95_ms: 500, errors_pct: 1};
}

function run_of(name, parts)
{
    return Object.assign({id: name, test: name, service: 'notes', remote: 'laptop', vus: 20, duration: '30s', duration_ms: 30000, phase: 'passed', started_at: NOW - 60000, ended_at: NOW - 29000, wake_ms: 12, live: null, lines: [], log_kept: false, result: result_of({}), error: null, via: null, said: []}, parts);
}

function result_of(parts)
{
    return Object.assign({reqs: 40196, rps: 1339.8, med_ms: 6.2, p95_ms: 18.4, max_ms: 212, errors: 0, p95_passed: true, errors_passed: true}, parts);
}

// [[name, p95, requests a second]] of the rows drawn
function cells_of(html)
{
    const rows = html.replace(/<!--.*?-->/gs, '').split('<tr').filter(v => v.includes('class="dt-name-main"'));
    return rows.map(v => [text_after(v, 'class="dt-name-main"'), text_after(v, 'data-fold="p95"'), text_after(v, 'data-fold="rps"')]);
}

// The first words past a mark: '18 ms' of <td data-fold="p95"><span class="">18 ms</span>
function text_after(html, mark)
{
    return html.slice(html.indexOf(mark) + mark.length).split('>').slice(1).map(v => v.split('<')[0].trim()).find(v => (v !== ''));
}
