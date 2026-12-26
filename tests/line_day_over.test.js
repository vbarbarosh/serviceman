const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// A line of a service's log says the hour alone, and the last 24 hours are of two days
test('a day stands over the first line of it, and over the first line shown', async function () {
    const {default: line_day_over} = await import(path.join(PUBLIC, 'line_day_over.js'));
    const {default: line_row} = await import(path.join(PUBLIC, 'line_row.js'));

    // By the clock of the one who looks, whatever its zone
    const times = [new Date(2026, 11, 25, 23, 58, 1), new Date(2026, 11, 25, 23, 59, 59, 999), new Date(2026, 11, 26, 0, 0, 0), new Date(2026, 11, 26, 9, 30, 0)];
    const rows = times.map(v => line_row({time_ms: v.getTime(), line: 'GET / 200', stream: 'stdout', label_set: 0}, [{}]));
    assert.deepStrictEqual(rows.map((v, i) => line_day_over(rows, i)), ['Friday 25 December', '', 'Saturday 26 December', '']);
});

test('the same day of another year is another day', async function () {
    const {default: line_day_over} = await import(path.join(PUBLIC, 'line_day_over.js'));
    const rows = [new Date(2025, 11, 26, 9), new Date(2026, 11, 26, 9)].map(v => ({time_ms: v.getTime()}));
    assert.deepStrictEqual([line_day_over(rows, 0), line_day_over(rows, 1)], ['Friday 26 December', 'Saturday 26 December']);
});
