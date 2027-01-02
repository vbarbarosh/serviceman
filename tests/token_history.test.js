const assert = require('assert');
const component_drive = require('./component_drive');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const TOKEN = {id: 'a1', label: 'the notes agent', rotated_at: null, revoked_at: null, used_at: '2026-12-23T15:41:07.123Z'};
const NONE = {uses: 0, changes: 0, refused: 0, failed: 0, in: 0, out: 0};

// The page goes by the clocks of where it is read: here a day in March has 23 hours, one in
// October 25
process.env.TZ = 'Europe/Athens';

test.beforeEach(async function () {
    globalThis.document = {visibilityState: 'visible'};
    (await page_of('page_under')).back_to([]);
});

test('a history is read a page at a time, and a search goes on until it has a page or there is no more', async function (t) {
    let found;

    // The day of the uses: one of any other year is said with it
    t.mock.timers.enable({apis: ['Date'], now: Date.parse('2026-12-23T15:41:07.123Z')});
    const serviceman = serviceman_of(t, [
        answer_of({rows: uses_of(50, 100), before: '20261223_150000_000_0001'}),
        answer_of({rows: uses_of(50, 50)}),
        answer_of({rows: [], before: '20261220_150000_000_0001', looked_ms: Date.parse('2026-12-20T15:00:00Z')}),
        new Promise(v => (found = v)),
        answer_of({rows: []}),
    ]);
    const {vm} = await history_live(t);
    assert.deepStrictEqual([vm.known, vm.busy], [false, true]);
    await until(() => (vm.busy === false));
    assert.deepStrictEqual([vm.rows.length, vm.total, vm.foot.map(v => v.text)], [50, 100, ['since 1 December 2026', '7.0KB in data/token_uses/a1']]);
    await vm.read(true);
    assert.deepStrictEqual([vm.rows.length, vm.rows[0].id, vm.before], [100, uses_of(1, 100)[0].id, null]);

    // A search reads as long as nothing is found; what was there stays till there is something else
    vm.find = 'plan.md';
    const looked = vm.read(false);
    await until(() => (serviceman.asks.length === 4));
    assert.deepStrictEqual([vm.rows.length, vm.looking_said], [100, 'Loading… back to Sunday 20 December, 17:00:00']);
    found(answer_of({rows: uses_of(1, 3)}));
    await looked;
    assert.deepStrictEqual([vm.rows.length, vm.busy], [1, false]);
    vm.find = 'nothing like it';
    await vm.read(false);
    assert.deepStrictEqual([vm.rows.length, vm.none_said], [0, 'No matches']);
    assert.deepStrictEqual(serviceman.asks, [
        '/api/v1/tokens/a1/uses?limit=50&show=all&find=&each=0&tz=Europe/Athens',
        '/api/v1/tokens/a1/uses?limit=50&show=all&find=&each=0&tz=Europe/Athens&before=20261223_150000_000_0001',
        '/api/v1/tokens/a1/uses?limit=50&show=all&find=plan.md&each=0&tz=Europe/Athens',
        '/api/v1/tokens/a1/uses?limit=50&show=all&find=plan.md&each=0&tz=Europe/Athens&before=20261220_150000_000_0001',
        '/api/v1/tokens/a1/uses?limit=50&show=all&find=nothing like it&each=0&tz=Europe/Athens',
    ]);
});

test('a program that polls is one row a day, though an answer ended in the middle of it', async function (t) {
    const [newest, older, other] = uses_of(3, 9);
    const same = {key: 'a1b2', from_ms: Date.parse('2026-12-23T15:30:00.000Z')};
    serviceman_of(t, [
        answer_of({rows: [Object.assign({}, newest, {times: 38392, same})], before: '20261223_154107_123_0001', looked_ms: Date.parse('2026-12-23T15:41:07.123Z')}),
        answer_of({rows: [Object.assign({}, older, {times: 24000, since: '2026-12-22T22:00:00.000Z', same: {key: 'a1b2', from_ms: 0}}), other]}),
    ]);
    const {vm} = await history_live(t);
    await until(() => (vm.busy === false));
    assert.deepStrictEqual(vm.rows.map(v => [v.id, v.times, v.since]), [[newest.id, 62392, '2026-12-22T22:00:00.000Z'], [other.id, 1, other.since]]);
});

test('an answer that comes late takes the place of no newer one, and one that never comes is said', async function (t) {
    let late;
    serviceman_of(t, [
        answer_of({rows: uses_of(1, 1)}),
        new Promise(v => (late = v)),
        answer_of({rows: uses_of(1, 7)}),
        {error: 'no token a1'},
    ]);
    const {vm} = await history_live(t);
    await until(() => (vm.busy === false));
    vm.find = 'slow';
    const slow = vm.read(false);
    vm.find = 'quick';
    await vm.read(false);
    late(answer_of({rows: uses_of(1, 3)}));
    await slow;
    assert.deepStrictEqual([vm.rows.map(v => v.id), vm.busy], [uses_of(1, 7).map(v => v.id), false]);
    await vm.read(false);
    assert.deepStrictEqual([vm.bad, vm.note, vm.rows.length], [true, 'Failed to load the history: no token a1', 1], 'and what was read stays');
});

test('new uses are counted as they come and read on a click; an empty history fills by itself; one going on is told as it is now', async function (t) {
    const [first] = uses_of(1, 1);
    const [shell] = uses_of(1, 4).map(v => Object.assign(v, {did: 'join terminal', what: 'work', outcome: 'open', status: null, upgrade: 'websocket'}));
    const serviceman = serviceman_of(t, [
        answer_of({rows: [], uses: 0}),
        answer_of({rows: [], uses: 1}),
        answer_of({rows: [first], uses: 1}),
        answer_of({rows: [], uses: 4}),
        answer_of({rows: [shell, first], uses: 4}),
        answer_of({rows: [], uses: 4}),
        {use: Object.assign({}, shell, {outcome: 'ok', status: 101, cut: 'the token was rotated', ms: 90000}), log: null},
    ]);
    const {vm, emitted} = await history_live(t, Object.assign({}, TOKEN, {used_at: null}));
    await until(() => (vm.busy === false));
    assert.deepStrictEqual([vm.rows.length, vm.fresh], [0, 0]);
    await vm.look_again();
    assert.deepStrictEqual([vm.rows.map(v => v.id), vm.fresh], [[first.id], 0], 'nothing was there to move');
    assert.deepStrictEqual(emitted[emitted.length - 1], ['used', '2026-12-23T15:41:07.123Z'], 'the page over it says when it was used');
    await vm.look_again();
    assert.deepStrictEqual([vm.rows.map(v => v.id), vm.fresh], [[first.id], 3], 'Show 3 new, and no row moved');
    await vm.read(false);
    assert.deepStrictEqual([vm.rows.length, vm.fresh, vm.rows[0].outcome], [2, 0, 'open']);
    await vm.look_again();
    assert.deepStrictEqual([vm.rows[0].outcome, vm.rows[0].cut, vm.rows[0].times], ['ok', 'the token was rotated', 1]);
    assert.strictEqual(serviceman.asks[serviceman.asks.length - 1], `/api/v1/tokens/a1/uses/${shell.id}`);

    // A tab nobody looks at asks nothing
    const asked = serviceman.asks.length;
    globalThis.document.visibilityState = 'hidden';
    await vm.look_again();
    assert.strictEqual(serviceman.asks.length, asked);
});

test('the counts asked again are those of the last day counted on, and go over the ones there', async function (t) {
    const serviceman = serviceman_of(t, [
        answer_of({rows: uses_of(1, 1), hours: {'2026-11-02T03': hour_of(40), '2026-12-23T15': hour_of(1)}}),
        answer_of({rows: [], hours: {'2026-12-23T15': hour_of(3), '2026-12-23T16': hour_of(2)}}),
        answer_of({rows: [], hours: {'2026-12-23T16': hour_of(2)}}),
    ]);
    const {vm} = await history_live(t);
    await until(() => (vm.busy === false));
    await vm.look_again();
    assert.deepStrictEqual([vm.total, vm.fresh, Object.keys(vm.counts.hours).length], [45, 4, 3]);
    await vm.look_again();
    assert.deepStrictEqual([vm.total, vm.fresh], [45, 4]);
    assert.deepStrictEqual(serviceman.asks.slice(1), ['2026-12-22T15:00:00Z', '2026-12-22T16:00:00Z'].map(v => `/api/v1/tokens/a1/uses?limit=0&hours_from=${Date.parse(v)}`));
});

test('a day and an hour picked are what is asked for and what the chips count', async function (t) {
    const hours = {'2026-12-21T21': hour_of(5), '2026-12-21T22': hour_of(3, {refused: 1}), '2026-12-22T09': hour_of(2, {changes: 2}), '2026-12-22T21': hour_of(4), '2026-12-22T22': hour_of(7)};
    const serviceman = serviceman_of(t, Array(4).fill(answer_of({rows: uses_of(1, 1), hours})));
    const {vm} = await history_live(t);
    await until(() => (vm.busy === false));
    assert.deepStrictEqual(vm.chips.map(v => `${v.label} ${v.count}`), ['All 21', 'Changes 2', 'Refused 1', 'Failed 0']);
    const day = new Date(2026, 11, 22).getTime();
    vm.picked({day, hour: null});
    await until(() => (vm.busy === false));
    assert.deepStrictEqual(vm.chips.map(v => `${v.label} ${v.count}`), ['All 9', 'Changes 2', 'Refused 1', 'Failed 0'], 'midnight here is 22:00 in UTC');
    vm.picked({day, hour: day + 11*3600000});
    await until(() => (vm.busy === false));
    vm.click_chip(vm.chips[1]);
    await until(() => (vm.busy === false));
    assert.deepStrictEqual(serviceman.asks.slice(1).map(v => v.replace(/^.*show=/, '')), [
        `all&find=&each=0&tz=Europe/Athens&from=${Date.parse('2026-12-21T22:00:00Z')}&to=${Date.parse('2026-12-22T22:00:00Z')}`,
        `all&find=&each=0&tz=Europe/Athens&from=${Date.parse('2026-12-22T09:00:00Z')}&to=${Date.parse('2026-12-22T10:00:00Z')}`,
        `changes&find=&each=0&tz=Europe/Athens&from=${Date.parse('2026-12-22T09:00:00Z')}&to=${Date.parse('2026-12-22T10:00:00Z')}`,
    ]);

    // Counted then, and its lines are gone since: that is no "nothing matches"
    vm.rows = [];
    assert.strictEqual(vm.none_said, 'Deleted: 256 MB limit');
});

test('a use opened by its address is read when it is not among the rows, and said to be missing when there is none', async function (t) {
    const page_under = await page_of('page_under');
    const [old] = uses_of(1, 1);
    const serviceman = serviceman_of(t, [{use: old, log: null}, answer_of({rows: uses_of(1, 9)}), {error: 'no use 20200101_000000_000_0000 in the history of this token, or no longer'}]);
    page_under.back_to(['a1', old.id]);
    const {vm} = await history_live(t);
    await until(() => (vm.busy === false) && (vm.opened !== null));
    assert.deepStrictEqual([vm.rows_all.length, vm.rows_all[1].id, vm.rows_all[1].times, vm.address_known, vm.missing], [2, old.id, 1, true, null]);
    page_under.back_to(['a1', uses_of(1, 9)[0].id]);
    await until(() => vm.address_known);
    assert.strictEqual(serviceman.asks.length, 2, 'one of the rows is there already');
    page_under.back_to(['a1', '20200101_000000_000_0000']);
    await until(() => (vm.missing !== null));
    assert.deepStrictEqual([vm.missing, vm.missing_said, vm.address_known], ['20200101_000000_000_0000', 'no use 20200101_000000_000_0000 in the history of this token, or no longer', false]);

    // The form that changes the token is under the same address, and is no use of it
    page_under.back_to(['a1', 'change']);
    await until(() => (vm.missing === null));
    assert.deepStrictEqual([vm.use_asked, serviceman.asks.length], [null, 3]);
});

test('the chart has a bar for each day up to today, a month at least, and for each hour of the day picked, however long', async function () {
    const now = Date.parse('2026-12-23T15:41:07.123Z');
    const hours = {'2026-09-01T10': hour_of(3), '2026-10-25T00': hour_of(1), '2026-12-22T21': hour_of(20, {changes: 2, refused: 1, in: 2048}), '2026-12-22T22': hour_of(5), '2026-12-23T15': hour_of(1)};
    const chart = await chart_of({hours: {'2026-12-23T15': hour_of(1)}, now});
    assert.deepStrictEqual([chart.bars.length, chart.has_earlier, chart.axis, chart.says], [30, false, ['24 Nov', 'today'], 'most 1, today']);
    assert.deepStrictEqual((await chart_of({hours: {}, now})).says, 'none');

    const long = await chart_of({hours, now});
    long.fits = 90;
    assert.deepStrictEqual([long.bars.length, long.has_earlier, long.says], [90, true, 'most 20, 22 Dec']);
    assert.deepStrictEqual(long.bars.slice(-2).map(v => [v.label, v.share, v.more]), [['Yesterday: 20 uses', 1, ['2 changes', '1 refused', '0 failed', '2.0KB sent', '0B received']], ['Today: 6 uses', 0.3, ['0 changes', '0 refused', '0 failed', '0B sent', '0B received']]]);
    long.back = 1;
    assert.deepStrictEqual([long.bars.length, long.bars[0].label, long.has_earlier], [90, 'Tuesday 1 September: 3 uses', false]);

    // By the clocks here: an hour less in March, one more in October, and each hour once
    const lengths = [[2026, 2, 29], [2026, 9, 25], [2026, 11, 22]].map(v => new Date(...v).getTime());
    assert.deepStrictEqual(await Promise.all(lengths.map(async v => (await chart_of({hours, now, day: v})).bars.length)), [23, 25, 24]);
    const october = await chart_of({hours, now, day: lengths[1]});
    assert.deepStrictEqual([october.bars.filter(v => (v.uses > 0)).map(v => v.label), october.says], [['03:00–03:00: 1 use'], '25 Oct: most 1, 03:00']);
});

// The first Earlier brought Later beside it, and pushed it from under the pointer
test('Earlier and Later stand over a chart longer than its room, disabled at its ends', async function () {
    const now = Date.parse('2026-12-23T15:41:07.123Z');
    const hours = {'2026-09-01T10': hour_of(3)};
    const ends = [0, 1, 3].map(v => chart_acts({hours, now}, {back: v}));
    assert.deepStrictEqual(await Promise.all(ends), [['Earlier', 'Later -'], ['Earlier', 'Later'], ['Earlier -', 'Later']]);
    assert.deepStrictEqual(await chart_acts({hours: {'2026-12-23T15': hour_of(1)}, now}), [], 'all of it is in sight');
    assert.deepStrictEqual(await chart_acts({hours, now, day: new Date(2026, 8, 1).getTime()}), ['All days']);
});

test('a bar picks its day, then its hour, and an hour again lets go of it; a day with nothing in it picks nothing', async function () {
    const now = Date.parse('2026-12-23T15:41:07.123Z');
    const [day, hour] = [new Date(2026, 11, 22).getTime(), new Date(2026, 11, 22, 23).getTime()];
    const hours = {'2026-12-22T21': hour_of(20)};
    const days = await chart_of({hours, now});
    assert.strictEqual(days.stop, 28, 'the keys come to the last day it was used on');
    days.click_bar(days.bars[27]);
    days.click_bar(days.bars[28]);
    days.keydown({key: 'ArrowLeft', preventDefault: () => null});
    assert.strictEqual(days.focused_at, 27);
    days.pointed = 27;
    days.keydown_page({key: 'a'});
    assert.strictEqual(days.pointed, 27);
    days.keydown_page({key: 'Escape'});
    assert.strictEqual(days.pointed, null, 'Esc puts its box away');
    const day_hours = await chart_of({hours, now, day});
    day_hours.click_bar(day_hours.bars[23]);
    const picked = await chart_of({hours, now, day, hour});
    assert.strictEqual(picked.stop, 23);
    picked.click_bar(picked.bars[23]);
    picked.click_all_days();
    assert.deepStrictEqual([days, day_hours, picked].flatMap(v => v.emitted), [['pick', {day, hour: null}], ['pick', {day, hour}], ['pick', {day, hour: null}], ['pick', {day: null, hour: null}]]);
});

test('a use\'s page says all the history has of it, a line each, and how to find its lines in the log', async function (t) {
    const token_use_page = await page_of('token_use_page');
    t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({use, log: 'data/logs/20261223.log'})));
    const [use] = uses_of(1, 1).map(v => Object.assign(v, {method: 'POST', path: '/api/v1/remotes/vps1/terminals', did: 'create terminal', what: 'work', asked: {name: 'work', env: ['API_KEY', 'HOST'], cwd: '~/notes'}, at: '2026-12-23T15:41:07.123Z', status: 400, error: 'no folder ~/notes', outcome: 'failed', ms: 1500, in: 61, out: 2041, from: '192.0.2.24', agent: 'notes-agent/2.1', group: 'c0k3f', times: 3, since: '2026-12-23T15:50:00.000Z', remote: 'vps1', right: 'terminals'}));
    const page = component_live(token_use_page, {token_id: 'a1', use});
    t.after(page.close);
    assert.deepStrictEqual(page.vm.rows.map(v => `${v.name}: ${v.text}${(v.name === 'When') ? '' : (v.more ? ` · ${v.more}` : '')}${v.bad ? ' (bad)' : ''}`), [
        'Request: POST /api/v1/remotes/vps1/terminals',
        'Asked: name: work\nenv: API_KEY=*** HOST=***\ncwd: ~/notes',
        'Remote: vps1',
        'Right: terminals',
        'Answer: 400: no folder ~/notes (bad)',
        'When: 23 December 2026, 17:41:07.123',
        'Took: 2s · 1,500 ms',
        'Sent: 61B',
        'Received: 2.0KB · 2,041 bytes',
        'From: 192.0.2.24',
        'Program: notes-agent/2.1',
        'Repeats: 3, 23 December 2026, 17:50:00.000 – 23 December 2026, 17:41:07.123',
    ]);
    await until(() => (page.vm.log !== null));
    assert.deepStrictEqual([page.vm.log, page.emitted], ['data/logs/20261223.log', [['read', use]]]);

    // What it has nothing to say of has no line; a list is a line for each of its things
    const lines = [
        {upgrade: 'websocket', status: 101, outcome: 'ok', cut: 'the caller left'},
        {status: null, outcome: 'open', ms: 2000},
        {status: null, outcome: 'refused', error: 'the token "a" has no right to this'},
        {status: null, outcome: 'failed', asked: {forwards: [{label: 'db'}, {label: 'web'}]}},
    ].map(v => component_drive(token_use_page, {token_id: 'a1', use: Object.assign({}, uses_of(1, 1)[0], {remote: null, right: null, in: null, out: null, agent: null, ms: null}, v)}).rows.filter(vv => ['Asked', 'Answer', 'Ended', 'Took'].includes(vv.name)).map(vv => `${vv.name}: ${vv.text}${vv.more ? ` · ${vv.more}` : ''}`));
    assert.deepStrictEqual(lines, [
        ['Answer: joined', 'Ended: the caller left'],
        ['Answer: running', 'Took: 2s · so far'],
        ['Answer: the token "a" has no right to this'],
        ['Asked: forwards:\n    {"label":"db"}\n    {"label":"web"}', 'Answer: none'],
    ]);
});

test('a line entered in a terminal is a row of its own, and its page leads to the whole terminal', async function (t) {
    const [line, joined] = uses_of(2, 9).map(v => Object.assign(v, {right: 'terminals', upgrade: 'websocket', remote: 'vps1', asked: {term: 'work'}, path: '/api/v1/shell?remote=vps1&term=work', recorded: null, not_recorded: null, terminal: null, typed: null}));
    Object.assign(line, {did: 'type in terminal', what: 'npm test', status: null, ms: null, in: null, out: null, terminal: joined.id});
    Object.assign(joined, {did: 'join terminal', what: 'work', status: 101, recorded: '2026-12-23T15:41:07.123Z'});
    const terminals = {dir: 'data/token_terminals/a1', bytes: 5*1024*1024, since_ms: Date.parse('2026-12-02T10:00:00Z'), error: null};
    const answer = Object.assign(answer_of({rows: [line, joined]}), {terminals});
    serviceman_of(t, [answer, Object.assign({}, answer, {terminals: Object.assign({}, terminals, {error: 'EACCES'})})]);
    const {vm} = await history_live(t);
    await until(() => (vm.busy === false));
    const [row, terminal] = vm.rows;
    assert.deepStrictEqual([vm.command_of(row), vm.line_of(row), vm.token_use_answer(row)], [{name: 'npm test', mono: true}, 'work on vps1', {tone: 'run', text: 'typed'}]);
    assert.deepStrictEqual([vm.command_of(terminal), vm.line_of(terminal), vm.token_use_answer(terminal).text], [{name: 'Join terminal', what: 'work', mono: false}, 'WebSocket /api/v1/shell?remote=vps1&term=work', 'joined']);
    const unwritten = Object.assign({}, terminal, {not_recorded: 'ENOSPC'});
    assert.deepStrictEqual([terminal, unwritten].map(v => [vm.tone_of(v), vm.row_class(v)]), [['', []], ['warn', 'dt-warn']]);
    assert.strictEqual(vm.line_of(unwritten), 'not recorded: ENOSPC');
    assert.deepStrictEqual(vm.foot.map(v => v.text), ['since 1 December 2026', '7.0KB in data/token_uses/a1', 'recordings since 2 December 2026: 5.0MB in data/token_terminals/a1']);
    await vm.read(false);
    assert.deepStrictEqual(vm.foot[2], {text: 'Failed to load recordings: EACCES', tone: 'bad'});

    const page_under = await page_of('page_under');
    const token_use_page = await page_of('token_use_page');
    page_under.back_to(['a1', line.id]);
    const page = component_drive(token_use_page, {token_id: 'a1', use: line});
    assert.strictEqual(page.is_terminal, true);
    assert.deepStrictEqual(page.rows.map(v => `${v.name}: ${v.text}`).filter(v => (v.startsWith('When') === false)), ['Input: npm test', 'Terminal: work', 'Remote: vps1', 'From: 192.0.2.24']);
    page.click_open(page.rows[1].opens);
    assert.deepStrictEqual(page_under.at, ['a1', joined.id]);
    assert.deepStrictEqual([joined, uses_of(1, 1)[0]].map(v => component_drive(token_use_page, {token_id: 'a1', use: v}).is_terminal), [true, false]);
});

test('a use is named by what it did, its answer is a pill, and its day a heading', async function () {
    const [format_day, token_use_answer, token_use_name] = await Promise.all(['format_day', 'token_use_answer', 'token_use_name'].map(page_of));
    assert.deepStrictEqual([{did: 'create folder', what: '~/notes'}, {did: 'read status', what: ''}, {did: null, what: '', method: 'GET', path: '/api/v1/secrets'}].map(token_use_name), ['Create folder: ~/notes', 'Read status', 'GET /api/v1/secrets']);
    assert.deepStrictEqual([
        {outcome: 'ok', status: 200, upgrade: null},
        {outcome: 'ok', status: 101, upgrade: 'websocket'},
        {outcome: 'open', status: null, upgrade: null},
        {outcome: 'refused', status: 403, upgrade: null},
        {outcome: 'failed', status: 502, upgrade: null},
        {outcome: 'failed', status: null, upgrade: null},
        {outcome: 'failed', status: 101, upgrade: 'websocket'},
    ].map(token_use_answer).map(v => `${v.tone} ${v.text}`), ['run 200', 'run joined', 'acc open', 'bad refused', 'busy 502', 'busy no response', 'busy not joined']);
    const now = Date.parse('2026-12-23T15:41:07.123Z');
    assert.deepStrictEqual(['2026-12-22T22:00:00Z', '2026-12-22T21:59:59Z', '2026-12-20T10:00:00Z', '2025-12-31T10:00:00Z'].map(v => format_day(v, now)), ['Today', 'Yesterday', 'Sunday 20 December', 'Wednesday 31 December 2025']);
});

test('a revoked token has a chip of its own once there is one, and what it was used for as its page is open is said over it', async function () {
    const page = component_drive(await page_of('tokens_form'), {});
    page.tokens = [Object.assign({}, TOKEN, {remotes: ['vps1']}), Object.assign({}, TOKEN, {id: 'a2', used_at: null, remotes: ['vps1']})];
    assert.deepStrictEqual(page.chips.map(v => `${v.label} ${v.count}`), ['All 2', 'Used 1', 'Unused 1']);
    page.revoked = [Object.assign({}, TOKEN, {id: 'a3', remotes: ['vps1'], revoked_at: '2026-12-23T16:00:00.000Z'})];
    assert.deepStrictEqual(page.chips.map(v => `${v.label} ${v.count}`), ['All 2', 'Used 1', 'Unused 1', 'Revoked 1']);
    assert.deepStrictEqual([page.tokens_shown.map(v => v.id), page.tokens_all.map(v => v.id)], [['a1', 'a2'], ['a1', 'a2', 'a3']]);
    page.show = 'revoked';
    assert.deepStrictEqual(page.tokens_shown.map(v => v.id), ['a3']);

    const rotated = {rotated_at: '2026-12-23T16:00:00.000Z', used_at: null};
    page.used(rotated, '2026-12-23T15:59:59.999Z');
    assert.strictEqual(rotated.used_at, null, 'the value it had before was');
    page.used(rotated, '2026-12-23T16:00:00.000Z');
    page.used(rotated, null);
    assert.strictEqual(rotated.used_at, '2026-12-23T16:00:00.000Z');
});

test('a token is changed on its own page: Save stays there with the list read anew, and the address the form had leads to it', async function (t) {
    const page_under = await page_of('page_under');
    const tokens_form = await page_of('tokens_form');
    const page = component_drive(tokens_form, {});
    page_under.open(['a1'], TOKEN.label);
    const listed = {tokens: [Object.assign({}, TOKEN, {label: 'the box'})], revoked: [], remotes: ['vps1'], services: [], socket: null, port: 3001, owner_token_file: null};
    const {asks} = serviceman_of(t, [listed, listed]);
    page.note = 'said before';
    await page.saved();
    assert.deepStrictEqual([page_under.at, page.note, asks, page.tokens.map(v => v.label)], [['a1'], '', ['/api/v1/tokens'], ['the box']]);

    page_under.back_to(['a1', 'change']);
    const {close} = component_live(tokens_form, {});
    t.after(close);
    assert.deepStrictEqual(page_under.at, ['a1'], 'opened by it');
    page_under.open(['a1', 'change'], 'Change');
    await until(() => (page_under.at.length === 1), 'gone to, with the list open');
    assert.deepStrictEqual(page_under.at, ['a1']);
    page_under.open(['a1', '20261223T154107123Z-1'], 'A use');
    await new Promise(setImmediate);
    assert.strictEqual(page_under.at.length, 2, 'a use of its history has its own');
});

// serviceman in the place of fetch till the test ends: each thing asked takes the next of
// `answers`, and its address is kept, read as a person would
function serviceman_of(t, answers)
{
    const asks = [];
    t.mock.method(globalThis, 'fetch', async function (url) {
        asks.push(decodeURIComponent(url).replaceAll('+', ' '));
        const body = await answers.shift();
        return new Response(JSON.stringify(body), {status: (body.error === undefined) ? 200 : 404});
    });
    return {asks};
}

function answer_of({rows, before = null, looked_ms = null, uses = 100, hours = null})
{
    return {rows, before, looked_ms, counts: {used_at: '2026-12-23T15:41:07.123Z', hours: (hours === null) ? {'2026-12-23T15': hour_of(uses)} : hours}, kept: {dir: 'data/token_uses/a1', bytes: 7168, since_ms: Date.parse('2026-12-01T10:00:00Z')}, terminals: {dir: 'data/token_terminals/a1', bytes: 0, since_ms: null, error: null}};
}

function hour_of(uses, more)
{
    return Object.assign({}, NONE, {uses}, more);
}

// `count` uses, the newest first, the newest being the `last`-th of them all
function uses_of(count, last)
{
    return Array.from({length: count}, (v, i) => ({id: `20261223_15${String(last - i).padStart(4, '0')}_000_0000`, at: '2026-12-23T15:41:07.123Z', since: '2026-12-23T15:41:07.123Z', times: 1, method: 'GET', path: '/api/v1/status', upgrade: null, did: 'read status', what: '', asked: null, status: 200, outcome: 'ok', error: null, cut: null, ms: 5, in: 0, out: 900, from: '192.0.2.24', agent: null, group: null, right: 'status', remote: null, same: null}));
}

async function history_live(t, token = TOKEN)
{
    const out = component_live(await page_of('token_history'), {token});
    t.after(out.close);
    return out;
}

// The chart as it is drawn before its room is measured; `focused_at` the bar the keys are on
async function chart_of(props)
{
    const out = component_drive(await page_of('token_uses_chart'), props);
    Object.assign(out, {$nextTick: nextTick, $refs: {room: {querySelectorAll: () => buttons_of(out)}}});
    return out;
}

// The buttons at the end of its head by their words, a disabled one with a dash after it
async function chart_acts(props, data)
{
    const chart = await page_of('token_uses_chart');
    const page = Object.assign({}, chart, {
        data: function () {
            return Object.assign(chart.data.call(this), data);
        },
    });
    const html = await renderToString(createSSRApp(page, props));
    const head = html.slice(0, html.indexOf('</p>'));
    return Array.from(head.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g), v => `${v[2]}${/ disabled/.test(v[1]) ? ' -' : ''}`);
}

// Its bars as the buttons they are drawn as: one focused says so on the chart
function buttons_of(chart)
{
    function focus(i) {
        chart.focused_at = i;
    }
    return chart.bars.map((v, i) => ({focus: focus.bind(null, i)}));
}

async function page_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

async function until(is_so)
{
    for (let i = 0; i < 200; i++) {
        if (is_so()) {
            return;
        }
        await new Promise(v => setTimeout(v, 10));
    }
    throw new Error('it did not come to be so in 2 s');
}
