const assert = require('assert');
const path = require('path');
const test = require('node:test');

const NOON = new Date(2026, 10, 20, 12, 0).getTime();

test('a time of today is said by its hour, one of another day with its day', async function () {
    const clock_of = (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'clock_of.js'))).default;
    assert.strictEqual(clock_of(new Date(2026, 10, 20, 9, 5).getTime(), NOON), '09:05');
    assert.strictEqual(clock_of(new Date(2026, 10, 20, 23, 59).getTime(), NOON), '23:59', 'later today');
    assert.strictEqual(clock_of(new Date(2026, 10, 19, 23, 59).getTime(), NOON), '19 Nov 23:59', 'less than a day ago, and still not today');
    assert.strictEqual(clock_of(new Date(2025, 10, 20, 9, 5).getTime(), NOON), '20 Nov 09:05', 'the same day of another year');
    assert.strictEqual(clock_of(new Date(2026, 10, 19, 9, 5).toISOString(), NOON), '19 Nov 09:05', 'an ISO string is the same moment');
    assert.match(clock_of(Date.now()), /^\d\d:\d\d$/, 'with no now given, by the clock of the one who looks');
});
