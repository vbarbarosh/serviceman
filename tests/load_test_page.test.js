const assert = require('assert');
const component_drawn = require('./component_drawn');
const path = require('path');
const test = require('node:test');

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
