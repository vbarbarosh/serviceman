const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const AT = '/api/v1/tokens/a1/uses/20261223_154107_123_0004/recording';
// The use that joined it, as its history has it (token_use_view)
const USE = {id: '20261223_154107_123_0004', right: 'terminals', upgrade: 'websocket', outcome: 'ok', recorded: '2026-12-23T15:41:07.123Z', not_recorded: null, terminal: null, typed: null};
const LINE = Object.assign({}, USE, {id: '20261223_154137_123_0005', recorded: null, terminal: USE.id, typed: {end: 'Enter', line: 'ls', hidden: null, keys: null, prompt: ''}});
const PARTS = [
    {part: '20261223_154107_123', from_ms: 0, to_ms: 31500, from_short_ms: 0, to_short_ms: 3500, bytes: 200},
    {part: '20261223_154207_123', from_ms: 60000, to_ms: 61250, from_short_ms: 5500, to_short_ms: 6750, bytes: 100},
];
const LINES = [
    {id: LINE.id, at: '2026-12-23T15:41:37.123Z', what: 'ls', ms: 30000, short_ms: 3000},
    {id: '20261223_154207_623_0006', at: '2026-12-23T15:42:07.623Z', what: 'pwd', ms: 60500, short_ms: 6000},
];
const INDEX = {open: false, dir: 'data/token_terminals/a1', not_recorded: null, begins_ms: Date.parse(USE.at), bytes: 300, wait_ms: 2000, parts: PARTS, lines: LINES};
const CASTS = {
    [PARTS[0].part]: cast_of([[1, 'o', '$ '], [31, 'o', 'ls\r\n'], [31.5, 'o', 'notes\r\n']]),
    [PARTS[1].part]: cast_of([[0, 'o', '$ '], [1, 'r', '100x30'], [1.25, 'o', 'pwd\r\n']]),
};

test('a recording opens at the first thing it shows, plays on into its next part, and stops at its end', async function (t) {
    const frames = frames_of();
    const serviceman = serviceman_of(t, {index: INDEX, casts: CASTS});
    const {vm} = await recording_live(t, USE);
    assert.deepStrictEqual([vm.is_reading, vm.none_said], [true, 'reading the recording…']);
    await until(() => (vm.part !== null));
    assert.deepStrictEqual([vm.moment, vm.count, vm.time_said, vm.playing, vm.line_now], [1000, 1, '0:01 / 0:06', false, null]);
    assert.deepStrictEqual([vm.part.cols, vm.part.rows], [80, 24]);
    assert.deepStrictEqual(vm.marks, [0.445, 0.89]);

    // At twice the speed, a frame each tenth of a second
    vm.click_speed(2);
    vm.click_play();
    assert.strictEqual(vm.playing, true);
    frames.go(12);
    assert.deepStrictEqual([vm.moment, vm.count, vm.line_now.what], [3200, 2, 'ls']);
    frames.go(12);
    await until(() => (vm.part.part === PARTS[1].part));
    assert.deepStrictEqual([vm.moment, vm.count], [5600, 1]);
    frames.go(12);
    await until(() => (vm.playing === false));
    assert.deepStrictEqual([vm.moment, vm.count, vm.time_said, vm.line_now.what], [6750, 3, '0:06 / 0:06', 'pwd']);
    assert.deepStrictEqual(serviceman.asks, [AT, `${AT}/${PARTS[0].part}`, `${AT}/${PARTS[1].part}`]);

    // Play at the end is from the beginning again, with nothing read twice
    vm.click_play();
    await until(() => (vm.part.part === PARTS[0].part));
    assert.deepStrictEqual([vm.playing, vm.moment, serviceman.asks.length], [true, 0, 3]);
    vm.click_play();
    frames.go(3);
    assert.deepStrictEqual([vm.playing, vm.moment], [false, 0]);
});

test('a wait is two seconds, or as long as it was, and the moment stays the same one', async function (t) {
    frames_of();
    serviceman_of(t, {index: INDEX, casts: CASTS});
    const {vm} = await recording_live(t, USE);
    await until(() => (vm.part !== null));
    vm.seek(3250);
    assert.deepStrictEqual([vm.count, vm.time_said], [2, '0:03 / 0:06']);
    vm.change_short();
    assert.deepStrictEqual([vm.moment, vm.count, vm.time_said, vm.lines.map(v => v.moment)], [31250, 2, '0:31 / 1:01', [30000, 60500]]);

    // In the middle of a wait that is cut short, no further than what ends it
    vm.seek(20000);
    vm.change_short();
    assert.deepStrictEqual([vm.moment, vm.time_said], [3000, '0:03 / 0:06']);
});

test('a line entered is a way to its moment: from its list, or as the page of the line opens', async function (t) {
    frames_of();
    const gone = Object.assign({}, LINES[0], {id: '20261223_154100_000_0003', what: 'before it', ms: null, short_ms: null});
    const serviceman = serviceman_of(t, {index: Object.assign({}, INDEX, {lines: [gone].concat(LINES)}), casts: CASTS});
    const {vm} = await recording_live(t, LINE);
    await until(() => (vm.part !== null));
    assert.deepStrictEqual([serviceman.asks[0], vm.moment, vm.line_now.id, vm.playing, vm.lines.length, vm.marks.length], [AT, 3000, LINE.id, false, 3, 2]);
    vm.line_pick(vm.lines[2]);
    assert.deepStrictEqual([vm.moment, vm.playing], [6000, true]);
    await until(() => (vm.part.part === PARTS[1].part));

    const old = await recording_live(t, Object.assign({}, LINE, {id: gone.id}));
    await until(() => (old.vm.part !== null));
    assert.deepStrictEqual([old.vm.moment, old.vm.bad, old.vm.note], [1000, false, 'The part of the recording this line is in is gone: the oldest go first.']);
});

test('a part that comes late is not shown once another moment was gone to', async function (t) {
    let come;

    frames_of();
    const late = new Promise(v => (come = v));
    const serviceman = serviceman_of(t, {index: INDEX, casts: Object.assign({}, CASTS, {[PARTS[1].part]: late.then(() => CASTS[PARTS[1].part])})});
    const {vm} = await recording_live(t, USE);
    await until(() => (vm.part !== null));
    vm.seek(6000);
    vm.seek(6100);
    vm.seek(3000);
    come();
    await until(() => vm.parts_read.has(PARTS[1].part));
    assert.deepStrictEqual([vm.part.part, vm.asked, vm.moment, serviceman.asks.length], [PARTS[0].part, null, 3000, 3]);
});

test('a terminal still open plays what there is, and goes on with what came since', async function (t) {
    const frames = frames_of();
    const short = {open: true, parts: [Object.assign({}, PARTS[0], {to_ms: 1000, to_short_ms: 1000})], lines: []};
    const kept = {index: Object.assign({}, INDEX, short), casts: {[PARTS[0].part]: cast_of([[1, 'o', '$ ']])}};
    const serviceman = serviceman_of(t, kept);
    const {vm, props} = await recording_live(t, Object.assign({}, USE, {outcome: 'open'}));
    await until(() => (vm.part !== null));
    assert.deepStrictEqual([vm.index.open, vm.time_said], [true, '0:01 / 0:01']);

    // Nothing came: it stops there, and does not ask again and again
    vm.play();
    frames.go(2);
    await until(() => (vm.playing === false));
    assert.strictEqual(serviceman.asks.length, 4);
    Object.assign(kept, {index: Object.assign({}, INDEX, {open: true, parts: PARTS.slice(0, 1), lines: LINES.slice(0, 1)}), casts: CASTS});
    vm.play();
    frames.go(2);
    await until(() => (vm.total === 3500) && (vm.asked === null));
    frames.go(5);
    assert.deepStrictEqual([vm.playing, vm.moment, vm.part.events.length], [true, 1500, 3]);

    // Left while its page is open: the rest of it is read
    vm.playing = false;
    kept.index = INDEX;
    props.use = USE;
    await until(() => (vm.index.open === false));
    assert.strictEqual(vm.time_said, '0:01 / 0:06');
});

test('where there is nothing to play it says why, and asks serviceman only when there may be', async function (t) {
    const none = {error: 'no recording of this use is kept', not_recorded: null};
    const cases = [
        [{outcome: 'refused', recorded: null}, none, 'None: it was refused, and no terminal was opened.', 0],
        [{recorded: null}, none, 'None: it was joined before terminals were recorded.', 0],
        [{outcome: 'failed', recorded: null}, none, 'None: no terminal was opened.', 0],
        [{outcome: 'open', recorded: null}, none, 'Nothing of it is recorded yet.', 0],
        [{outcome: 'open'}, none, 'Nothing of it is recorded yet.', 1],
        [{}, none, 'Kept no more: recordings take 10 GB at most, and the oldest go first.', 1],
        [{}, Object.assign({}, none, {not_recorded: 'ENOSPC: no space left on device, write'}), 'Not recorded: ENOSPC: no space left on device, write. The terminal itself went on, and the lines entered in it are in the history.', 1],
    ];
    for (const [about, index, said, asks] of cases) {
        const serviceman = serviceman_of(t, {index, status: 404, casts: {}});
        const {vm} = await recording_live(t, Object.assign({}, USE, about));
        await until(() => (vm.is_reading === false));
        assert.deepStrictEqual([vm.none_said, vm.index, serviceman.asks.length, vm.may_ask], [said, null, asks, ((about.outcome === 'open') && (asks === 1))]);
    }
});

test('one only just joined is read once its recording is begun; one that shows nothing says so', async function (t) {
    const serviceman = serviceman_of(t, {index: Object.assign({}, INDEX, {open: true, parts: [Object.assign({}, PARTS[0], {to_ms: 0, to_short_ms: 0})], lines: []}), casts: {[PARTS[0].part]: cast_of([])}});
    const {vm, props} = await recording_live(t, Object.assign({}, USE, {outcome: 'open', recorded: null}));
    assert.deepStrictEqual([serviceman.asks.length, vm.is_reading], [0, false]);
    props.use = Object.assign({}, USE, {outcome: 'open'});
    await until(() => (vm.part !== null));
    assert.deepStrictEqual([vm.is_empty, vm.moment, vm.time_said, vm.count], [true, 0, '0:00 / 0:00', 0]);
});

test('one that could not all be written plays what there is, and says why; what serviceman refuses is said in its words, and asked again', async function (t) {
    const kept = {index: {error: 'EACCES: permission denied, scandir'}, status: 500, casts: {}};
    frames_of();
    serviceman_of(t, kept);
    const {vm} = await recording_live(t, USE);
    await until(() => (vm.is_reading === false));
    assert.deepStrictEqual([vm.none_said, vm.bad, vm.may_ask], ['The recording could not be read: EACCES: permission denied, scandir', true, true]);
    Object.assign(kept, {index: Object.assign({}, INDEX, {not_recorded: 'ENOSPC'}), status: 200, casts: {[PARTS[0].part]: CASTS[PARTS[0].part]}});
    await vm.read();
    assert.deepStrictEqual([vm.bad, vm.not_recorded, vm.time_said], [false, 'ENOSPC', '0:01 / 0:06']);

    // A part gone since: it stops there and says so, and goes back to what it has
    vm.play();
    vm.seek(6000);
    await until(() => vm.bad);
    assert.deepStrictEqual([vm.note, vm.playing], ['This part of it could not be read: no such part of this recording, or no longer: the oldest go first', false]);
    vm.seek(3000);
    assert.deepStrictEqual([vm.bad, vm.note, vm.part.part], [false, '', PARTS[0].part]);
});

test('a moment is said as a player does', async function () {
    const format_playtime = await page_of('format_playtime');
    assert.deepStrictEqual([0, 7999, 760000, 10931000, 266400000].map(format_playtime), ['0:00', '0:07', '12:40', '3:02:11', '74:00:00']);
});

// The time by hand: each frame a tenth of a second after the one before it
function frames_of()
{
    let now = 0;
    let next = null;

    globalThis.requestAnimationFrame = function (come) {
        next = come;
        return 1;
    };
    globalThis.cancelAnimationFrame = function () {
        next = null;
    };
    return {go};

    function go(count) {
        for (let i = 0; (i < count) && (next !== null); ++i) {
            const come = next;
            next = null;
            now += 100;
            come(now);
        }
    }
}

// serviceman in the place of fetch till the test ends, answering what `kept` has by then
function serviceman_of(t, kept)
{
    const asks = [];
    t.mock.method(globalThis, 'fetch', async function (url) {
        asks.push(url);
        if (url === AT) {
            return new Response(JSON.stringify(kept.index), {status: kept.status || 200});
        }
        const cast = await kept.casts[url.slice(AT.length + 1)];
        return (cast === undefined) ? new Response(JSON.stringify({error: 'no such part of this recording, or no longer: the oldest go first'}), {status: 404}) : new Response(cast);
    });
    return {asks};
}

async function recording_live(t, use)
{
    const out = component_live(await page_of('token_recording'), {token_id: 'a1', use});
    t.after(out.close);
    return out;
}

function cast_of(events)
{
    return [{version: 2, width: 80, height: 24}].concat(events).map(v => `${JSON.stringify(v)}\n`).join('');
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
