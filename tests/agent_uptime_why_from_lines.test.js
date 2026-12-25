const agent_uptime_why_from_lines = require('../src/agent/src/agent_uptime_why_from_lines');
const assert = require('assert');
const os = require('os');
const test = require('node:test');

// How long some task waited, in percent of the last 10 seconds, on a machine in each state
const CALM = {cpu: 3.15, memory: 0, io: 1.36};
const NO_CPU = {cpu: 95.15, memory: 0, io: 40.17};
const NO_DISK = {cpu: 12.5, memory: 0, io: 97.8};
const NO_MEMORY = {cpu: 90.33, memory: 96.38, io: 86.57};

test('a gap is said by what the lines on both sides of it tell', function () {
    const cases = [
        ['memory', 'out of memory, seen in the line after', {wait: CALM}, {wait: NO_MEMORY}],
        ['memory', 'and in the line before, when the stall began while it was read', {wait: NO_MEMORY}, {wait: CALM}],
        ['memory', 'servermon ended with it', {wait: CALM}, {wait: NO_MEMORY, cpu: null, started: 'gone'}],
        ['disk', 'the disk stood still', {wait: CALM}, {wait: NO_DISK}],
        ['disk', 'and servermon, silent for long, was started again', {wait: CALM}, {wait: NO_DISK, cpu: null, started: 'silent'}],
        ['cpu', 'more to count than there are CPUs', {wait: CALM}, {wait: NO_CPU}],
        ['slept', 'the machine slept', {slept: 40}, {slept: 80}],
        ['slept', 'and was busy when it fell asleep', {wait: NO_CPU, slept: 0}, {wait: NO_CPU, slept: 40}],
        ['servermon', 'servermon ended', {}, {cpu: null, started: 'gone'}],
        ['servermon', 'on a machine whose CPU and disk are always busy', {wait: NO_CPU}, {wait: NO_DISK, cpu: null, started: 'gone'}],
        ['servermon', 'servermon was stuck by itself', {}, {cpu: null, started: 'silent'}],
        ['servermon', 'servermon ended on a kernel without /proc/pressure', {wait: null}, {wait: null, cpu: null, started: 'gone'}],
        [null, 'a kernel without /proc/pressure cannot say it was overloaded', {wait: null}, {wait: null, cpu: null, started: 'silent'}],
        [null, 'the same servermon goes on, and nothing held it', {slept: 40}, {slept: 41}],
    ];
    for (const [why, said, before, after] of cases) {
        assert.strictEqual(agent_uptime_why_from_lines(line_of(0, before), line_of(50, after)), why, said);
    }
    assert.strictEqual(agent_uptime_why_from_lines('{"time":"2026-10-18T10:00:00+03:00","bo', line_of(50, {})), null, 'a line cut short by the power going');
});

// Lines from before servermon said how long the machine has slept
test('without the time slept a machine that has slept is not told from a servermon that stopped', function (t) {
    const before = line_of(0, {slept: undefined});
    const after = line_of(50, {slept: undefined, wait: NO_MEMORY});

    // Awake for ten days since its boot
    const awake = 10*24*3600;
    t.mock.method(process.hrtime, 'bigint', () => BigInt(awake)*1000000000n);
    t.mock.method(Date, 'now', () => Date.parse('2026-10-18T11:00:00+03:00'));

    t.mock.method(os, 'uptime', () => awake + 3600);
    assert.strictEqual(agent_uptime_why_from_lines(before, after), 'stopped', 'it has slept for an hour');
    assert.strictEqual(agent_uptime_why_from_lines(before, line_of(50, {slept: 3600, wait: NO_MEMORY})), 'stopped', 'when, the first line that says it does not');
    t.mock.method(os, 'uptime', () => awake);
    assert.strictEqual(agent_uptime_why_from_lines(before, after), 'memory', 'it has not slept since its boot');
    assert.strictEqual(agent_uptime_why_from_lines(before, line_of(50, {wait: NO_MEMORY})), 'memory', 'nor by the first line that says it');
    t.mock.method(Date, 'now', () => Date.parse('2027-10-18T11:00:00+03:00'));
    assert.strictEqual(agent_uptime_why_from_lines(before, after), 'stopped', 'they are from a boot before this one');
});

// servermon's line `at` seconds after 10:00, on a calm machine but for `facts`
function line_of(at, facts)
{
    const time = new Date(Date.parse('2026-10-18T10:00:00Z') + at*1000).toISOString().slice(0, 19);
    return JSON.stringify(Object.assign({time: `${time}+03:00`, boot: 1760000000, cpu: 40, wait: CALM, slept: 0}, facts));
}
