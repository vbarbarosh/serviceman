const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

// The days and hours are the browser's own; in this one the clock is changed on 25 October 2026
process.env.TZ = 'Europe/Berlin';

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const HOUR_MS = 3600000;
// A Tuesday, 20:30
const NOW = at('2026-10-27', '20:30');

test('a row a day, midnight to midnight, today last, and how long it ran that day at its end', async function () {
    const page = await page_of([
        ['2026-10-21 00:00', 'running'],
        ['2026-10-22 23:59', 'asleep', 'idle for 10m'],
        ['2026-10-26 09:00', 'starting'],
        ['2026-10-26 09:00:02', 'running'],
        ['2026-10-26 09:00:50', 'asleep', 'idle for 10m'],
        ['2026-10-27 09:00', 'starting'],
        ['2026-10-27 09:00:02', 'running'],
    ]);
    assert.deepStrictEqual(page.days.map(v => `${v.label}: ${(v.ran_ms === 0) ? '' : page.format_hours(v.ran_ms)}`), ['Wed 21: 24h', 'Thu 22: 23h 59m', 'Fri 23: ', 'Sat 24: ', 'Sun 25: ', 'Mon 26: 48s', 'Today: 11h 29m']);
    assert.strictEqual(page.summary, 'ran 2d 11h · 2 starts, 2s each');
    assert.deepStrictEqual(page.days[1].bands.map(v => v.state), ['running', 'asleep']);
    assert.deepStrictEqual(page.days[2].bands, [{state: 'asleep', left: 0, width: 100}]);
    assert.strictEqual(page.days[2].title, 'Friday 23 October');
    const today = page.days[6].bands.at(-1);
    assert.ok(Math.abs(today.left + today.width - 20.5/24*100) < 0.001, 'the hours to come are empty');
});

test('on the day the clock is changed the row is as long as that day', async function () {
    const page = await page_of([['2026-10-21 00:00', 'running']]);
    const sunday = page.days[4];
    assert.deepStrictEqual([page.format_hours(sunday.ran_ms), (sunday.until - sunday.since)/HOUR_MS], ['25h', 25]);
    assert.deepStrictEqual(sunday.hours, [7/25*100, 13/25*100, 19/25*100], 'six o\'clock is seven hours in');
    assert.deepStrictEqual(page.days[5].hours, [25, 50, 75]);
    assert.ok(page.days.every((v, i) => (i === 0) || (v.since === page.days[i - 1].until)));
});

test('the head says in short how it ran, how often it started and how long a start took', async function () {
    assert.strictEqual((await page_of([['2026-10-21 00:00', 'asleep']])).summary, 'did not run');
    assert.strictEqual((await page_of([['2026-10-21 00:00', 'running']])).summary, 'ran 6d 21h');
    assert.strictEqual((await page_of([['2026-10-27 09:00', 'starting'], ['2026-10-27 09:00:02.140', 'running'], ['2026-10-27 10:00', 'asleep']])).summary, 'ran 59m · 1 start, 2.1s');
    const failed = [['2026-10-27 09:00', 'starting'], ['2026-10-27 09:00:30', 'failed', 'no route'], ['2026-10-27 10:00', 'failed', 'code 3', 7]];
    assert.strictEqual((await page_of(failed)).summary, 'did not run · 8 starts · 8 failed');

    // One that ran for an hour and then ended with an error did start
    assert.strictEqual((await page_of([['2026-10-27 09:00', 'starting'], ['2026-10-27 09:00:01', 'running'], ['2026-10-27 10:00', 'failed', 'it ended by itself: code 3']])).summary, 'ran 59m · 1 start, 1s');
});

test('the box says from when to when, what it was and why, and of a run how it ended', async function () {
    const spans = [
        ['2026-10-21 00:00', 'unknown'],
        ['2026-10-26 08:00', 'asleep'],
        ['2026-10-26 10:02', 'starting'],
        ['2026-10-26 10:02:02.100', 'running'],
        ['2026-10-26 10:24', 'asleep', 'idle for 10m'],
        ['2026-10-26 13:00', 'running'],
        ['2026-10-26 14:00', 'stopped', 'by hand'],
        ['2026-10-26 15:00', 'starting'],
        ['2026-10-26 15:00:30', 'failed', 'it listens on 8099, not on 8081'],
        ['2026-10-26 15:10', 'failed', 'it ended by itself: code 3', 12],
        ['2026-10-26 16:00', 'running'],
        ['2026-10-26 17:00', 'away', 'laptop'],
        ['2026-10-26 18:00', 'running'],
        ['2026-10-26 19:00', 'off', 'it was stopped'],
        ['2026-10-26 20:00', 'running'],
        ['2026-10-26 21:00', 'stopped', 'it ended by itself: code 0'],
        ['2026-10-26 22:00', 'running'],
        ['2026-10-27 01:00', 'stopped', 'a newer image came down'],
        ['2026-10-27 01:00:05', 'starting'],
        ['2026-10-27 01:00:06', 'running'],
    ];
    const page = await page_of(spans);
    assert.deepStrictEqual(await said_on(page, 5), [
        'until 08:00 · not known: serviceman\'s log begins then',
        '08:00 – 10:02 · slept 2h 2m',
        '10:02:00 – 10:02:02 · started in 2.1s',
        '10:02 – 10:24 · ran 21m · slept: idle for 10m',
        '10:24 – 13:00 · slept 2h 36m · idle for 10m',
        '13:00 – 14:00 · ran 1h · stopped by hand',
        '14:00 – 15:00 · stopped by hand 1h',
        '15:00:00 – 15:00:30 · was starting for 30s · failed: it listens on 8099, not on 8081',
        '15:00 – 15:10 · failed, down 9m 30s · it listens on 8099, not on 8081',
        '15:10 – 16:00 · 12 starts failed, down 50m · it ended by itself: code 3',
        '16:00 – 17:00 · ran 1h · then laptop was away',
        '17:00 – 18:00 · laptop was away 1h',
        '18:00 – 19:00 · ran 1h · then serviceman was off',
        '19:00 – 20:00 · serviceman was off 1h · it was stopped',
        '20:00 – 21:00 · ran 1h · it ended by itself: code 0',
        '21:00 – 22:00 · stopped 1h · it ended by itself: code 0',
        '22:00 – 27 Oct 01:00 · ran 3h · stopped: a newer image came down',
    ]);
    assert.deepStrictEqual(await said_on(page, 6), [
        '26 Oct 22:00 – 01:00 · ran 3h · stopped: a newer image came down',
        '01:00:00 – 01:00:05 · stopped 5s · a newer image came down',
        '01:00:05 – 01:00:06 · started in 1s',
        '01:00 – now · running for 19h 29m',
    ]);
    const always = await page_of([['2026-10-21 00:00', 'running']]);
    assert.deepStrictEqual((await said_on(always, 0)).concat(await said_on(always, 6)), ['before 00:00 – now · running for over 6d 21h', 'before 21 Oct 00:00 – now · running for over 6d 21h']);
    const whole = await page_of([['2026-10-21 00:00', 'asleep'], ['2026-10-23 00:00', 'running'], ['2026-10-24 00:00', 'asleep']]);
    assert.strictEqual((await said_on(whole, 2)).at(-1), '00:00 – 24:00 · ran 1d · slept');
});

test('the arrows walk the bands of a row and its days, and what is pointed at stays through the next reading', async function () {
    const page = await page_of([['2026-10-21 00:00', 'asleep'], ['2026-10-27 09:00', 'starting'], ['2026-10-27 09:00:02', 'running']]);
    const focused = [];
    page.$refs = {tracks: page.days.map((v, i) => ({focus: () => focused.push(i)}))};
    assert.strictEqual(page.row, 6, 'the Tab key goes to today first');
    press(page, 'End', 6);
    assert.strictEqual(page.shown.state, 'running');
    press(page, 'ArrowLeft', 6);
    assert.strictEqual(page.shown.state, 'starting');
    press(page, 'ArrowLeft', 6);
    press(page, 'ArrowLeft', 6);
    assert.strictEqual(page.shown.state, 'asleep', 'no further than the first');
    press(page, 'ArrowUp', 6);
    assert.deepStrictEqual([page.row, focused], [5, [5]]);
    assert.strictEqual(press(page, 'Tab', 5), false, 'any other key is the page\'s');
    press(page, 'ArrowRight', 5);
    assert.strictEqual(page.shown.state, 'asleep');
    page.data = Object.assign({}, page.data, {until: NOW + 60000});
    page.now = NOW + 60000;
    assert.strictEqual(page.shown.state, 'asleep');
    page.unpoint();
    assert.strictEqual(page.shown, null);
});

// A start is narrower than the pointer's own tip
test('a start is pointed at beside the run it began, and a tap again puts the box away', async function () {
    const page = await page_of([['2026-10-21 00:00', 'asleep'], ['2026-10-27 12:00', 'starting'], ['2026-10-27 12:00:02', 'running'], ['2026-10-27 13:00', 'asleep']]);
    function event_at(x) {
        return {pointerType: 'mouse', clientX: 100 + x, currentTarget: {getBoundingClientRect: () => ({left: 100, width: 720})}};
    }
    function state_at(x) {
        page.pointermove_track(event_at(x), 6);
        return (page.shown === null) ? null : page.shown.state;
    }
    assert.deepStrictEqual([10, 356, 359, 361, 364, 380, 400, 700].map(state_at), ['asleep', 'asleep', 'starting', 'starting', 'running', 'running', 'asleep', null]);
    page.hovered = null;
    page.pointermove_track(Object.assign(event_at(380), {pointerType: 'touch'}), 6);
    assert.strictEqual(page.shown, null, 'a finger that scrolls points at nothing');
    page.click_track(event_at(380), 6);
    assert.strictEqual(page.shown.state, 'running');
    page.click_track(event_at(381), 6);
    assert.strictEqual(page.shown, null);
});

// A service started every minute, and drawn a pixel each
test('bands nearer to each other than a pixel are drawn as one', async function () {
    const {default: uptime_days} = await import(path.join(PUBLIC, 'uptime_days.js'));
    const spans = [];
    for (let since = at('2026-10-27', '00:00'); since < NOW; since += 60000) {
        spans.push({since, until: since + 2000, state: 'starting', why: ''}, {since: since + 2000, until: since + 60000, state: 'running', why: ''});
    }
    const [today] = uptime_days(spans, NOW, 1);
    assert.strictEqual(today.spans.length, 2460);
    assert.deepStrictEqual(today.bands.map(v => v.state), ['starting', 'running']);
});

test('what was read stays while the next is read and where that fails, and the last one asked for counts', async function (t) {
    const page = await page_of(null);
    assert.deepStrictEqual([page.days.length, page.summary], [7, 'did not run'], 'the rows are there before their bands');
    const asked = [];
    t.mock.method(globalThis, 'fetch', function (url) {
        return new Promise(function (resolve) {
            asked.push({url, answer: (status, body) => resolve(new Response(JSON.stringify(body), {status}))});
        });
    });
    const first = page.load();
    const second = page.load();
    assert.match(asked[0].url, /^\/api\/v1\/services\/crm\/uptime\?since=\d+$/);
    asked[1].answer(200, answer_of([['2026-10-21 00:00', 'running']]));
    await second;
    asked[0].answer(200, answer_of([['2026-10-21 00:00', 'asleep']]));
    await first;
    assert.strictEqual(page.data.spans[0].state, 'running');
    assert.strictEqual(page.now, NOW, 'serviceman\'s own clock');
    page.read_at -= 30000;
    page.grow();
    assert.ok(page.now >= NOW + 30000, 'the last band grows by itself');

    const third = page.load();
    asked[2].answer(500, {error: 'the log cannot be read'});
    await third;
    const {now} = page;
    page.grow();
    assert.deepStrictEqual([page.data.spans[0].state, page.trouble, page.now], ['running', 'the log cannot be read', now], 'and no more where nothing is heard');
});

test('the card: its rows, why it could not be read, and no more than words where serviceman writes no log', async function () {
    const spans = [['2026-10-21 00:00', 'asleep'], ['2026-10-27 09:00', 'starting'], ['2026-10-27 09:00:02', 'running']];
    const html = await drawn_of({data: answer_of(spans), now: NOW});
    assert.strictEqual((html.match(/role="slider"/g) || []).length, 7);
    assert.match(html, /tabindex="0" aria-label="Tuesday 27 October" aria-valuemin="0" aria-valuemax="2" aria-valuenow="0" aria-valuetext="11h 29m"/);
    assert.match(html, /class="starting uptime-band" style="right:62.4\d*%;width:0.0\d*%;"/);
    assert.match(html, /ran 11h 29m · 1 start, 2s/);
    const failed = await drawn_of({trouble: 'Could not read when it ran: fetch failed'});
    assert.match(failed, /Could not read when it ran: fetch failed<\/span><button type="button">Try again/);
    const words = 'serviceman writes no log file (SERVICEMAN_LOG_DIR=none), and that is where this comes from: nothing is known';
    const unwritten = await drawn_of({trouble: words, is_unwritten: true});
    assert.ok(unwritten.includes(`<p class="muted svc-none">${words}</p>`));
    assert.strictEqual(/Try again|slider|did not run/.test(unwritten), false);
});

// Only what serviceman starts has an Overview (service_tab_allowed), so the chart is always of one it knows
test('on the Overview it stands under the newest lines', async function () {
    const {default: service_overview} = await import(path.join(PUBLIC, 'service_overview.js'));
    const html = await renderToString(createSSRApp(service_overview, {view: {name: 'crm', phase: 'running', said: ['listening on 8080']}}));
    const words = html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.match(words, /^Its newest lines All logs → listening on 8080 When it ran .*What runs and its addresses: on Settings \.$/);
});

function at(day, time)
{
    return new Date(`${day}T${time}`).getTime();
}

// The answer of the last week, its spans written [from, state, why, starts], each up to the next
function answer_of(rows)
{
    const begins = rows.map(v => at(...v[0].split(' ')));
    const spans = rows.map(function ([, state, why = '', starts], i) {
        return Object.assign({since: begins[i], until: begins[i + 1] ?? NOW, state, why}, (starts === undefined) ? {} : {starts});
    });
    return {since: at('2026-10-21', '00:00'), until: NOW, spans};
}

async function page_of(rows)
{
    const {default: service_uptime} = await import(path.join(PUBLIC, 'service_uptime.js'));
    const page = component_drive(service_uptime, {view: {name: 'crm', phase: 'running'}});
    return Object.assign(page, {now: NOW}, (rows === null) ? {} : {data: answer_of(rows)});
}

// What each band of a day says, first to last, by its arrows
async function said_on(page, i)
{
    const out = [];
    press(page, 'Home', i);
    for (const span of page.days[i].spans) {
        assert.strictEqual(page.shown.index, span.index);
        out.push(`${page.box.when} · ${page.box.said}`);
        press(page, 'ArrowRight', i);
    }
    return out;
}

// Whether the key was the row's own
function press(page, key, i)
{
    let taken = false;
    page.keydown_track({key, preventDefault: () => (taken = true)}, i);
    return taken;
}

async function drawn_of(state)
{
    const {default: service_uptime} = await import(path.join(PUBLIC, 'service_uptime.js'));
    const component = Object.assign({}, service_uptime, {data: () => Object.assign(service_uptime.data(), state)});
    return await renderToString(createSSRApp(component, {view: {name: 'crm', phase: 'running'}}));
}
