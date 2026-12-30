const asks_taken = require('./asks_taken');
const assert = require('assert');
const component_drive = require('./component_drive');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const LOGLINE = {endpoint: 'http://logline:3000/lines', ui: null, viewer: '/logline/viewer/', admin: 'logline', admin_kept: true};

// Where Logline is, said the first time: a step for its address, one for the token and one for the
// viewer, and nothing goes out while the address is missing or wrong
test('Where Logline is: an address with its path, then the token and the viewer', async function (t) {
    const asks = asks_taken(t, [[400, {error: 'logline.endpoint: not so'}], [200, {}]]);
    const {vm: form, emitted} = await form_live(t, null);
    assert.deepStrictEqual([form.mode_now, form.steps.map(v => v.name)], ['steps', ['Address', 'Token', 'Viewer']]);
    const said = [];
    for (const endpoint of ['', 'logline:3000', 'http://logline:3000', 'http://logline:3000/lines?x=1', 'http://logline:3000/lines']) {
        form.endpoint = endpoint;
        said.push([form.step_ok.why, form.steps[0].answer]);
    }
    const wrong = 'An address with its path, like http://logline:3000/lines';
    assert.deepStrictEqual(said, [['The address first', ''], [wrong, ''], [wrong, ''], [wrong, ''], ['', 'http://logline:3000/lines']]);

    form.keydown_enter();
    form.token = 's3cret';
    form.keydown_enter();
    assert.deepStrictEqual([form.step, form.token_line, asks], [2, 'its token goes to the Secrets library, as logline', []]);
    form.viewer = 'logline:8081';
    await form.save();
    assert.deepStrictEqual([form.note, form.step, asks.length], ['An address like http://logline:8081/', 2, 0]);

    // What serviceman refuses is said, and what was typed stays
    form.viewer = '';
    await form.save();
    assert.deepStrictEqual([form.note, form.busy, form.endpoint, emitted], ['logline.endpoint: not so', false, 'http://logline:3000/lines', []]);
    await form.save();
    assert.deepStrictEqual(asks[1], ['PUT', '/api/v1/logline', {endpoint: 'http://logline:3000/lines', admin_token: 's3cret', ui: ''}]);
    assert.deepStrictEqual(emitted, [['saved']]);
});

test('Where Logline is, changed: on one page, and a token left empty stays the one kept', async function (t) {
    const asks = asks_taken(t, [[200, {}]]);
    const {vm: form} = await form_live(t, Object.assign({}, LOGLINE, {ui: 'http://logline:8081/'}));
    assert.deepStrictEqual([form.mode_now, form.endpoint, form.viewer, form.token], ['page', 'http://logline:3000/lines', 'http://logline:8081/', '']);
    assert.deepStrictEqual([form.steps[1].answer, form.token_line, form.step_ok.ok], ['kept in Secrets', 'its token stays as it is kept, logline', true]);
    await form.save();
    assert.deepStrictEqual(asks, [['PUT', '/api/v1/logline', {endpoint: 'http://logline:3000/lines', admin_token: '', ui: 'http://logline:8081/'}]]);
});

// Emptying the address was how Logline was taken away: now it is an action, asked first
test('Logline is taken away by an action of its own, asked first', async function (t) {
    const asks = asks_taken(t, [[500, {error: 'the file is read-only'}], [200, {}]]);
    const page = await pane_of({logline: LOGLINE, services: [], remotes: []});
    page.leave = function () {
        page.emitted.push(['left']);
    };
    page.asking_away = true;
    await page.click_take_it_away();
    assert.deepStrictEqual([page.away_error, page.asking_away, page.busy, page.emitted], ['the file is read-only', true, false, []]);
    await page.click_take_it_away();
    assert.deepStrictEqual([page.away_error, page.asking_away, page.emitted], ['', false, [['left'], ['saved']]]);
    assert.deepStrictEqual(asks[1], ['PUT', '/api/v1/logline', {endpoint: ''}]);
});

test('Logline on its machine: the same, a file older there, a machine not found', async function () {
    const page = await pane_of({logline: LOGLINE, services: [], remotes: []});
    const said = [];
    for (const place of [{dir: '~/logline', remote: 'vps1', differs: 0, files: [{path: 'a.js', state: 'same'}]}, {dir: '~/logline', remote: 'vps1', differs: 1, files: [{path: 'a.js', state: 'older'}, {path: 'b.js', state: 'same'}]}]) {
        page.place = place;
        said.push([page.place_found, page.place_says, page.place_changed.map(v => v.path)]);
    }
    assert.deepStrictEqual(said, [
        [true, 'the same as the one serviceman carries', []],
        [true, '1 file differs from the one serviceman carries', ['a.js']],
    ]);
    page.place = {error: 'no service is named logline'};
    assert.deepStrictEqual([page.place_found, page.place_changed], [false, []]);
});

// "Last sent" stood empty in every row and never folded: on a phone it left the machines' names
// one letter a line
test('Logline’s list of the machines has no column empty in every row, and folds all but the name and how it stands', async function () {
    const data_table = (await import(path.join(PUBLIC, 'data_table.js'))).default;
    const quiet = {name: 'vps1', title: '', phase: 'online', machine: null, logline: {logs: 'off', endpoint: LOGLINE.endpoint, status: null, floor: null, error: null}};
    const sends = {name: 'laptop', title: 'Laptop', phase: 'online', machine: null, logline: {logs: 'all', endpoint: LOGLINE.endpoint, floor: 1, error: null, status: {collecting: true, sent: {lines: 101}, waiting: {lines: 0}, last_answer: 'ok', last_sent_at: new Date().toISOString()}}};
    async function shown(remotes) {
        const page = await pane_of({logline: LOGLINE, services: [], remotes});
        const table = component_drive(data_table, {columns: page.columns, rows: page.rows});
        return table.columns_shown.map(v => `${v.label}${Number.isFinite(v.fold) ? ', folds' : ''}`);
    }
    assert.deepStrictEqual(await shown([quiet]), ['Remote', 'Status']);
    assert.deepStrictEqual(await shown([quiet, sends]), ['Remote', 'Status', 'Sent, folds', 'Waiting, folds', 'Last sent, folds']);
});

// With one day kept its bar is today's, at the right end, not the whole chart
test('Space: the bars stand for a month at least, and for every day when they go back further', async function () {
    const days = (await import(path.join(PUBLIC, 'logline_days.js'))).default;
    const page = component_drive(days, {viewer: '/logline/viewer/'});
    page.said = {today: '2026-12-22', ttl: null, undated: {bytes: 0}, days: [{day: '2026-12-22', rows: 5, bytes: 10, raw: 90}]};
    assert.deepStrictEqual([page.chart.length, page.chart[0].day, page.chart[29].day], [30, '2026-11-23', '2026-12-22']);
    assert.deepStrictEqual(page.chart.filter(v => (v.share > 0)).map(v => v.day), ['2026-12-22']);
    page.said.days.unshift({day: '2026-11-01', rows: 5, bytes: 20, raw: 90});
    assert.deepStrictEqual([page.chart.length, page.chart[0].day, page.chart[51].day], [52, '2026-11-01', '2026-12-22']);
});

// The form of where Logline is, its watchers running
async function form_live(t, logline)
{
    const form = (await import(path.join(PUBLIC, 'logline_where_form.js'))).default;
    const out = component_live(Object.assign({}, form, {mounted: undefined}), {logline});
    t.after(out.close);
    return out;
}

async function pane_of(state)
{
    const logline_pane = (await import(path.join(PUBLIC, 'logline_pane.js'))).default;
    return component_drive(logline_pane, {state});
}
