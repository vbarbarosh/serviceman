const assert = require('assert');
const component_drive = require('./component_drive.js');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const MINUTE = 60000;
const GB = 1024**3;

async function module_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// History's answer for 1h, a point a minute; skip: the minutes the machine did not measure
function hour_of(cpu_of, skip)
{
    const since = Date.UTC(2026, 10, 20, 19, 0);
    const points = [];
    for (let i = 0; i < 60; ++i) {
        if (skip.includes(i) === false) {
            points.push({at: since + i*MINUTE, cpu: cpu_of(i), mem: 2e9, mem_total: 8e9, disk: 112e9, disk_total: 160e9});
        }
    }
    return {range: '1h', since, until: since + 60*MINUTE, step_ms: MINUTE, points};
}

// The bar says CPU, Memory and Disk from the same points History charts them from: its number is
// the newest point, never the status's own (23% here), CPU as a share and Memory and Disk as the
// size taken; of how much is in the title, where there is room for it
test('a machine\'s bar says the newest point of what History is drawn from', async function () {
    const remote_facts = await module_of('remote_facts');
    const view = {phase: 'online', machine: {cpu_busy: 0.23, mem: {used: 2e9, total: 8e9}, disk: {used: 112e9, total: 160e9}}};
    const facts = remote_facts(view, hour_of(v => v/100, []));
    assert.deepStrictEqual(said_of(facts), ['CPU 59%', 'Mem 1.9 GB', 'Disk 104 GB']);
    assert.deepStrictEqual(facts.map(v => v.title), ['CPU: 59%, now', 'Memory: 1.9 GB of 7.5 GB, now', 'All its disks together: 104 GB of 149 GB, now']);
    assert.deepStrictEqual(facts.map(v => v.dim), [false, false, false]);
    assert.deepStrictEqual(remote_facts({phase: 'offline', left_at: null, machine: null}, null), [], 'none of a machine nothing is known of');
});

// A machine that measured nothing for the last minutes (its agent began again, it woke from sleep):
// its numbers are not said as now
test('a machine whose newest point is minutes old says no number', async function () {
    const remote_facts = await module_of('remote_facts');
    const view = {phase: 'online', machine: {cpu_busy: null, mem: {free: null, total: 8e9}, disk: {free: null, total: 160e9}}};
    const facts = remote_facts(view, hour_of(() => 0.5, [55, 56, 57, 58, 59]));
    assert.deepStrictEqual(said_of(facts), ['CPU —', 'Mem —', 'Disk —']);
    assert.strictEqual(facts[1].title, 'Memory: —, now');
});

// Before the first reading, and where there is none, the bar says what the agent last said, all its
// disks together where it counts them; so of a machine away, whose reading is an old one: dim, the
// title says since when
test('a machine with no reading says its agent\'s numbers, and one away the last it said', async function () {
    const remote_facts = await module_of('remote_facts');
    const clock_of = await module_of('clock_of');
    const machine = {cpu_busy: 0.23, mem: {free: 2*GB, total: 8*GB}, disk: {free: 60*GB, total: 160*GB}, disks: null};
    assert.deepStrictEqual(said_of(remote_facts({phase: 'online', machine}, null)), ['CPU 23%', 'Mem 6 GB', 'Disk 100 GB']);
    assert.deepStrictEqual(said_of(remote_facts({phase: 'online', machine}, undefined)), ['CPU 23%', 'Mem 6 GB', 'Disk 100 GB'], 'while the first is read');
    const disks = Object.assign({}, machine, {disks: {used: 1.2*1024*GB, total: 2*1024*GB, count: 3}});
    assert.strictEqual(remote_facts({phase: 'online', machine: disks}, null)[2].title, 'All its disks together: 1.2 TB of 2 TB, now');
    const silent = Object.assign({}, machine, {cpu_busy: null, mem: {free: null, total: 8*GB}});
    assert.deepStrictEqual(said_of(remote_facts({phase: 'online', machine: silent}, null)), ['CPU —', 'Mem —', 'Disk 100 GB'], 'a number it does not say');

    const left_at = Date.UTC(2026, 10, 20, 19, 0);
    const away = remote_facts({phase: 'away', left_at, machine}, hour_of(() => 0.5, []));
    assert.deepStrictEqual(said_of(away), ['CPU 23%', 'Mem 6 GB', 'Disk 100 GB']);
    assert.deepStrictEqual(away.map(v => v.dim), [true, true, true]);
    assert.strictEqual(away[0].title, `CPU: 23%, at ${clock_of(left_at)}, the last it said`);
    assert.strictEqual(remote_facts({phase: 'away', left_at: null, machine}, null)[0].title, 'CPU: 23%, the last it said');
});

// An app's page says the machine it runs on as the machine's own page does
test('an app\'s page says its machine\'s Memory and Disk in sizes', async function () {
    const machine_facts = await module_of('machine_facts');
    const remote = {name: 'server', phase: 'online', machine: {cpu_busy: 0.4, mem: {free: 21*GB, total: 62*GB}, disk: {free: 228*GB, total: 438*GB}}};
    assert.deepStrictEqual(machine_facts(remote).map(v => `${v.label} ${v.value} ${v.small}`.trim()), ['CPU 40%', 'Memory 41 GB of 62 GB', 'Disk 210 GB of 438 GB']);
    assert.deepStrictEqual(machine_facts(Object.assign({}, remote, {phase: 'away'})), [], 'none while it is away');
});

// The bar says how much is taken; how much there is stands in the Machine card
test('a machine\'s card says what it has: its cores, its memory and its disks', async function () {
    const remote_overview = await module_of('remote_overview');
    const machine = {cpu: {count: 20}, mem: {free: 21*GB, total: 62*GB}, disk: {free: 228*GB, total: 438*GB}, disks: null};

    assert.strictEqual(said({}), '20 cores · 62 GB memory · 438 GB disk');
    assert.strictEqual(said({cpu: {count: 1}, disks: {used: 0, total: 2*1024*GB, count: 3}}), '1 core · 62 GB memory · 2 TB disk', 'all its disks together');
    assert.strictEqual(said({cpu: null, mem: {free: null, total: 0}, disk: {free: null, total: 0}}), '', 'nothing its agent does not say');

    function said(changed) {
        const view = {phase: 'online', machine: Object.assign({}, machine, changed)};
        return component_drive(remote_overview, {view}).hardware_said;
    }
});

function said_of(facts)
{
    return facts.map(v => `${v.label} ${v.value}`);
}
