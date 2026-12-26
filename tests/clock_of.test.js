const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const NOON = new Date(2026, 10, 20, 12, 0).getTime();

test('a time of today is said by its hour, one of another day with its day', async function () {
    const clock_of = (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'clock_of.js'))).default;
    assert.strictEqual(clock_of(new Date(2026, 10, 20, 9, 5).getTime(), NOON), '09:05');
    assert.strictEqual(clock_of(new Date(2026, 10, 20, 23, 59).getTime(), NOON), '23:59', 'later today');
    assert.strictEqual(clock_of(new Date(2026, 10, 19, 23, 59).getTime(), NOON), '19 Nov 23:59', 'less than a day ago, and still not today');
    assert.strictEqual(clock_of(new Date(2025, 10, 20, 9, 5).getTime(), NOON), '20 Nov 09:05', 'the same day of another year');
    assert.strictEqual(clock_of(new Date(2026, 10, 19, 9, 5).toISOString(), NOON), '19 Nov 09:05', 'an ISO string is the same moment');
    assert.match(clock_of(Date.now()), /^\d\d:\d\d$/, 'with no now given, by the clock of the one who looks');
    assert.strictEqual(clock_of(new Date(2026, 10, 20, 9, 5, 7).getTime(), NOON, {seconds: true}), '09:05:07', 'to its second, where more than one comes in a minute');
    assert.strictEqual(clock_of(new Date(2026, 10, 19, 23, 5, 7).getTime(), NOON, {seconds: true}), '19 Nov 23:05:07');
});

test('a moment is said whole for a title: its day, its month by name and its second', async function () {
    const moment_of = (await import(path.join(ROOT, 'src', 'main', 'public', 'moment_of.js'))).default;
    assert.match(moment_of(new Date(2026, 11, 25, 23, 19, 4).getTime()), /^25 December 2026(,| at) 23:19:04$/);
});

// Left to the browser, the same moment was 11:26:24 PM on five pages and 23:26 on the others, and
// a date was 3/9/2027: the ninth of March, or the third of September
test('no page leaves it to the browser how a time is written', function () {
    const folders = [path.join('src', 'main', 'public')].concat(fs.readdirSync(path.join(ROOT, 'modules')).map(v => path.join('modules', v, 'ui')));
    const files = folders.filter(v => fs.existsSync(path.join(ROOT, v))).flatMap(v => fs.readdirSync(path.join(ROOT, v)).map(vv => path.join(v, vv))).filter(v => v.endsWith('.js'));
    const left = /\.toLocale(Date|Time)String\((\)|\[\])|new Date\([^\n]*?\)\.toLocaleString\((\)|\[\])|DateTimeFormat\((\[\]|undefined)/;
    assert.ok(files.length > 200, `${files.length} files`);
    assert.deepStrictEqual(files.filter(v => left.test(fs.readFileSync(path.join(ROOT, v), 'utf8'))), []);
});
