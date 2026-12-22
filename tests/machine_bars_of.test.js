const assert = require('assert');
const path = require('path');
const test = require('node:test');

const GB = 1024*1024*1024;

test('a machine\'s CPU, memory and disk in percent, and what each comes to', async function () {
    assert.deepStrictEqual(await bars_of({}), [
        {key: 'cpu', label: 'CPU', percent: 23, level: '', text: '23% busy of 4 cores · load 0.90'},
        {key: 'memory', label: 'Memory', percent: 75, level: '', text: '6.0GB of 8.0GB used'},
        {key: 'disk', label: 'Disk', percent: 91, level: 'filling', text: '910GB of 1000GB used · 3 disks'},
    ]);
});

test('from 80% a bar is orange, from 92% red', async function () {
    const levels = await Promise.all([0.79, 0.8, 0.91, 0.92, 1].map(v => bars_of({cpu_busy: v})));
    assert.deepStrictEqual(levels.map(v => v[0].level), ['', 'filling', 'filling', 'full', 'full']);
});

test('an agent that does not count its disks yet: the one it lives on', async function () {
    const [, , disk] = await bars_of({disks: null});
    assert.deepStrictEqual([disk.percent, disk.text], [60, '60.0GB of 100GB used']);
});

test('a number the machine does not say has no bar', async function () {
    const silent = {cpu_busy: null, load: null, mem: {total: 8*GB, free: null}, disks: null};
    assert.deepStrictEqual((await bars_of(silent)).map(v => v.key), ['disk']);
    assert.deepStrictEqual(await bars_of(Object.assign({}, silent, {disk: {path: '/', total: 100*GB, free: null}})), []);
    const [cpu] = await bars_of({cpu: {count: 1}, load: null});
    assert.strictEqual(cpu.text, '23% busy of 1 core');
});

test('no bars while a machine is away, nor for one never heard', async function () {
    const machine_bars_of = await machine_bars_of_read();
    assert.deepStrictEqual(machine_bars_of({phase: 'offline', machine: machine({})}), [], 'the last it said is not how it stands');
    assert.deepStrictEqual(machine_bars_of({phase: 'online', machine: null}), []);
});

async function bars_of(more)
{
    const machine_bars_of = await machine_bars_of_read();
    return machine_bars_of({phase: 'online', machine: machine(more)});
}

async function machine_bars_of_read()
{
    return (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'machine_bars_of.js'))).default;
}

function machine(more)
{
    return Object.assign({cpu: {count: 4}, cpu_busy: 0.23, load: 0.9, mem: {total: 8*GB, free: 2*GB}, disk: {path: '/', total: 100*GB, free: 40*GB}, disks: {count: 3, total: 1000*GB, used: 910*GB}}, more);
}
