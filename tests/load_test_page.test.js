const assert = require('assert');
const component_drawn = require('./component_drawn');
const path = require('path');
const test = require('node:test');
const {createSSRApp, reactive} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const NOW = new Date(2026, 9, 4, 12, 0, 0).getTime();
const NEVER_RAN = {id: 'a1', test: 'front', phase: 'error', started_at: NOW - 60000, ended_at: NOW - 59000, duration_ms: 30000, wake_ms: null, live: null, lines: [], said: [], result: null, error: 'No address: planner'};
const RESULT = {reqs: 1200, rps: 40, med_ms: 12, p95_ms: 30, p95_passed: true, max_ms: 90, errors: 0, errors_passed: true};
const WIDE_TABLE = {template: '<div><slot :folded="[]"/></div>'};
const RAN = Object.assign({}, NEVER_RAN, {id: 'b2', phase: 'passed', error: null, result: RESULT});

// A run that could not begin has no numbers. Its row once read them all the same, and with a run
// that had some beside it the page drew no run at all
test('a run that never began stands beside the ones that did, with why', async function (t) {
    const words = await page_words(t, [NEVER_RAN, RAN]);
    assert.ok(words.includes('No address: planner'), words);
    assert.ok(words.includes('1,200'), words);
});

test('a cold start is said of the run that saw one alone', async function (t) {
    const words = await page_words(t, [RAN, Object.assign({}, RAN, {id: 'c3', wake_ms: 2400})]);
    assert.ok(words.includes('2,400 ms'), words);
    assert.ok(words.includes('running') === false, words);
});

// Its numbers had a card of their own over the runs: it came with the run, grew with the lines k6
// printed and went at its end, and Runs under it moved each time
test('the run going now has the row of its result from the start', async function () {
    const going = Object.assign({}, RAN, {id: 'd4', phase: 'running', ended_at: null, duration: '30s', live: {ms: 7600, vus: 20, done: 9120}, lines: ['running (0m07.6s), 20/20 VUs'], result: null});
    const waking = Object.assign({}, going, {phase: 'waking', live: null});
    assert.deepStrictEqual(await rows_of([RAN, waking]), ['1m ago | starting | — | — | — | — | — | — | —', '1m ago | passed | 1,200 | 40 | 12 ms | 30 ms | 90 ms | 0% | ']);
    assert.deepStrictEqual(await rows_of([RAN, going]), ['1m ago | running | 9,120 | 1,200 | — | — | — | — | —', '1m ago | passed | 1,200 | 40 | 12 ms | 30 ms | 90 ms | 0% | ']);
});

// One that ended with its page open had no log on it
test('a run\'s page has its last lines while it goes, then its whole log', async function (t) {
    const {default: load_run_page} = await import(path.join(PUBLIC, 'load_run_page.js'));
    const asked = [];
    t.mock.method(globalThis, 'fetch', async function (url) {
        asked.push(url);
        return {ok: true, text: async () => 'the whole of it'};
    });
    const going = Object.assign({}, RAN, {phase: 'running', ended_at: null, lines: ['running (0m07.6s)'], log_kept: false, result: null});
    const state = reactive({run: going});
    const page = component_drawn({components: {'load-run-page': load_run_page}, props: ['state'], template: '<load-run-page :run="state.run"/>'}, {state});
    t.after(page.close);
    assert.deepStrictEqual([page.root.text(), asked], ['Logrunning (0m07.6s)', []]);

    state.run = Object.assign({}, RAN, {log_kept: true});
    await new Promise(v => setImmediate(v));
    assert.deepStrictEqual([page.root.text(), asked], ['Logthe whole of it', ['/api/v1/load-test-runs/b2/log']]);
});

// The runs as they are drawn, the words of a row's columns each
async function rows_of(runs)
{
    const {default: load_test_page} = await import(path.join(PUBLIC, 'load_test_page.js'));
    const spec = {name: 'front', service: 'planner', vus: 10, duration: '30s'};
    const html = await renderToString(createSSRApp(load_test_page, {test: spec, state: {now: NOW, load_test_runs: runs}, call: async () => ''}));
    assert.strictEqual(html.replace(/<!--.*?-->/gs, '').indexOf('<div class="data-table-room'), 0, 'nothing over the runs');
    return html.split('<tr').filter(v => v.includes('class="dt-name-main"')).map(function (row) {
        // The first cell has the state as well, for a phone
        const cells = Array.from(row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs), v => v[1].replace(/<[^>]*>/g, '').trim());
        cells[0] = / class="dt-name-main"[^>]*>([^<]*)</.exec(row)[1];
        return cells.join(' | ');
    });
}

// What the page of a load test with these runs says
async function page_words(t, runs)
{
    const {default: load_test_page} = await import(path.join(PUBLIC, 'load_test_page.js'));
    const {default: data_table} = await import(path.join(PUBLIC, 'data_table.js'));

    // The table as it is, but for the part that measures how wide its columns are
    const wide = Object.assign({}, data_table, {components: Object.assign({}, data_table.components, {'fold-table': WIDE_TABLE})});
    const component = Object.assign({}, load_test_page, {components: Object.assign({}, load_test_page.components, {'data-table': wide})});
    const spec = {name: 'front', service: 'planner', url: null, path: '/', vus: 10, duration: '30s', remote: null, p95_ms: null, errors: null};
    const page = component_drawn(component, {test: spec, state: {now: NOW, load_tests: [spec], load_test_runs: runs, services: [], remotes: []}, call: async () => ''});
    t.after(page.close);
    return page.root.text();
}
