const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const MINUTE = 60000;

async function module_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// History's answer for 1h, a point a minute; skip: the minutes the remote did not measure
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

// The line starts again after minutes not measured, as History's does, and the area closes
// under each run
test('a chart of the hour breaks where the remote did not measure', async function () {
    const head_spark = await module_of('head_spark');
    const spark = head_spark(hour_of(() => 0.5, [41, 42, 43, 44]), v => v.cpu*100);
    assert.strictEqual(spark.line.split('M').length - 1, 2, 'two runs');
    assert.strictEqual(spark.area.split('Z').length - 1, 2, 'two areas');
    assert.deepStrictEqual([spark.least, spark.most], [50, 50]);
    assert.strictEqual(spark.last.x, 119);
    assert.strictEqual(spark.last.y, 15);
});

// The scale is 0 to 100% whatever the numbers: a share past it is drawn at its edge, a point
// with no number is a gap
test('a chart\'s scale is fixed at 0 to 100%', async function () {
    const head_spark = await module_of('head_spark');
    const spark = head_spark(hour_of(v => (v === 59) ? 1.4 : ((v === 10) ? null : 0), []), v => (v.cpu === null) ? null : v.cpu*100);
    assert.strictEqual(spark.last.y, 0, 'over 100% at the top');
    assert.strictEqual(spark.most, 140, 'the title says the number as measured');
    assert.strictEqual(spark.line.split('M').length - 1, 2, 'the point with no number breaks the line');
});

// No hour, no points or an empty range: no chart, and the head keeps its bar
test('nothing to chart draws no chart', async function () {
    const head_spark = await module_of('head_spark');
    assert.strictEqual(head_spark(null, v => v.cpu), null);
    assert.strictEqual(head_spark({since: 0, until: 0, step_ms: MINUTE, points: []}, v => v.cpu), null);
    assert.strictEqual(head_spark(hour_of(() => null, []), v => v.cpu), null);
});

// The head says and charts CPU, Memory and Disk from the same points History charts them from:
// its number is the newest point, never the status's own (23% here), CPU as a share and Memory
// and Disk as the size taken, of how much; its title says what the chart covers and its dashed
// lines, in the number's own unit
test('a remote\'s head says its newest point and charts its range, titled with its span', async function () {
    const remote_facts = await module_of('remote_facts');
    const view = {phase: 'online', machine: {cpu_busy: 0.23, mem: {used: 2e9, total: 8e9}, disk: {used: 112e9, total: 160e9}}};
    const facts = remote_facts(view, hour_of(v => v/100, []));
    assert.deepStrictEqual(facts.map(v => v.label), ['CPU', 'Memory', 'Disk']);
    assert.deepStrictEqual(facts.map(v => v.value), ['59%', '1.9 GB', '104 GB'], 'the newest point\'s, as History\'s line ends');
    assert.deepStrictEqual(facts.map(v => v.small), ['', 'of 7.5 GB', 'of 149 GB']);
    assert.deepStrictEqual(facts.map(v => v.whole), [false, true, true], 'a phone keeps a size\'s whole');
    assert.deepStrictEqual(facts.map(v => v.share), [0.59, 0.25, 0.7], 'the bar where there is no chart');
    assert.strictEqual(facts[0].title, 'CPU, last hour: 0 to 59%');
    assert.strictEqual(facts[1].title, 'Memory, last hour: 1.9 GB');
    assert.strictEqual(facts[2].title, 'Disk, last hour: 104 GB');
    assert.deepStrictEqual(remote_facts(view, null).map(v => v.spark), [null, null, null], 'no hour, the bars');
    assert.deepStrictEqual(remote_facts(view, undefined).map(v => v.spark.line), ['', '', ''], 'while it is read, an empty chart');
});

// Away, the hour kept is the last one read: drawn grey when it ends where the remote went, and
// not at all when it was read long before, which it would be taken for its last
test('an away remote charts the hour before it went, never an older one', async function () {
    const remote_facts = await module_of('remote_facts');
    const clock_of = await module_of('clock_of');
    const hour = Object.assign(hour_of(() => 0.04, []), {away: true});
    const view = {phase: 'away', left_at: hour.until + 40000, machine: {cpu_busy: 0.04, mem: {used: 2e9, total: 8e9}, disk: {used: 112e9, total: 160e9}}};
    const facts = remote_facts(view, hour);
    assert.strictEqual(facts[0].title, `CPU, hour before ${clock_of(hour.until)}: 4%`);
    assert.ok(facts.every(v => v.dim && (v.spark !== null)), 'grey charts');
    const later = Object.assign({}, view, {left_at: hour.until + 3*86400000});
    assert.deepStrictEqual(remote_facts(later, hour).map(v => v.spark), [null, null, null], 'an hour from days before is not drawn');
});

// Memory and Disk say the size taken however much the remote has: a span in one unit says it
// once, a span across two says both, a terabyte disk says TB
test('a head says Memory and Disk in sizes, from a few megabytes to terabytes', async function () {
    const remote_facts = await module_of('remote_facts');
    const GB = 1024**3;
    const view = {phase: 'online', machine: {cpu_busy: 0.23, mem: {free: 6*GB, total: 8*GB}, disk: {free: 1.5*1024*GB, total: 2*1024*GB}}};
    const hour = hour_of(v => v/100, []);
    for (const [i, point] of hour.points.entries()) {
        Object.assign(point, {mem: (i < 30) ? 512*1024**2 : 1.2*GB, mem_total: 8*GB, disk: 1.5*1024*GB, disk_total: 2*1024*GB});
    }
    const facts = remote_facts(view, hour);
    assert.deepStrictEqual(facts.map(v => `${v.value} ${v.small}`.trim()), ['59%', '1.2 GB of 8 GB', '1.5 TB of 2 TB']);
    assert.strictEqual(facts[1].title, 'Memory, last hour: 512 MB to 1.2 GB');
    assert.strictEqual(facts[2].title, 'Disk, last hour: 1.5 TB');
    for (const point of hour.points) {
        point.mem += 2*GB;
    }
    assert.strictEqual(remote_facts(view, hour)[1].title, 'Memory, last hour: 2.5 to 3.2 GB', 'one unit, said once');
});

// A remote that measured nothing for the last minutes (its agent began again, it woke from sleep):
// its numbers are not said as now, and what it did measure is charted, in the sizes it has
test('a head whose newest point is minutes old says no number, and charts what there is', async function () {
    const remote_facts = await module_of('remote_facts');
    const view = {phase: 'online', machine: {cpu_busy: null, mem: {free: null, total: 8e9}, disk: {free: null, total: 160e9}}};
    const facts = remote_facts(view, hour_of(() => 0.5, [55, 56, 57, 58, 59]));
    assert.deepStrictEqual(facts.map(v => v.value), ['—', '—', '—'], 'nothing is known of now');
    assert.deepStrictEqual(facts.map(v => v.small), ['', '', '']);
    assert.ok(facts.every(v => (v.spark.line !== '')), 'the minutes before are charted');
    assert.deepStrictEqual(facts.map(v => v.title), [
        'CPU, last hour: 50%',
        'Memory, last hour: 1.9 GB',
        'Disk, last hour: 104 GB',
    ]);
});

// Before the first reading, and where there is none, the head says what the agent last said:
// Memory and Disk in sizes there too, all its disks together where it counts them; away, dim
test('a head with no reading says the agent\'s Memory and Disk in sizes', async function () {
    const remote_facts = await module_of('remote_facts');
    const GB = 1024**3;
    const machine = {cpu_busy: 0.23, mem: {free: 2*GB, total: 8*GB}, disk: {free: 60*GB, total: 160*GB}, disks: null};
    const said = remote_facts({phase: 'online', machine}, null);
    assert.deepStrictEqual(said.map(v => `${v.value} ${v.small}`.trim()), ['23%', '6 GB of 8 GB', '100 GB of 160 GB']);
    assert.deepStrictEqual(said.map(v => v.share), [0.23, 0.75, 0.625], 'each with its bar');
    assert.deepStrictEqual(said.map(v => v.whole === true), [false, true, true], 'a phone keeps a size\'s whole');
    const disks = Object.assign({}, machine, {disks: {used: 1.2*1024*GB, total: 2*1024*GB, count: 3}});
    assert.strictEqual(remote_facts({phase: 'online', machine: disks}, null)[2].value, '1.2 TB', 'every disk together');
    const away = remote_facts({phase: 'away', left_at: Date.UTC(2026, 10, 20, 19, 0), machine}, null);
    assert.deepStrictEqual(away.map(v => [v.value, v.dim]), [['23%', true], ['6 GB', true], ['100 GB', true]]);
    assert.strictEqual(away[1].small, 'of 8 GB');

    // "at 20 Nov 19:00" beside the number ran over the line and into Memory
    const days = remote_facts({phase: 'away', left_at: new Date(2026, 10, 20, 19, 0).getTime(), machine}, null)[0];
    assert.deepStrictEqual([days.small, days.title], ['20 Nov', 'Last known, 20 Nov 19:00']);
    assert.match(remote_facts({phase: 'away', left_at: Date.now(), machine}, null)[0].small, /^at \d\d:\d\d$/);
    const silent = remote_facts({phase: 'online', machine: Object.assign({}, machine, {cpu_busy: null, mem: {free: null, total: 8*GB}})}, null);
    assert.deepStrictEqual(silent.map(v => v.value), ['—', '—', '100 GB'], 'a number it does not say');
});

// A service's head says the remote it runs on as the remote's own head does
test('a service\'s head says its remote\'s Memory and Disk in sizes', async function () {
    const machine_facts = await module_of('machine_facts');
    const GB = 1024**3;
    const remote = {name: 'server', phase: 'online', machine: {cpu_busy: 0.4, mem: {free: 21*GB, total: 62*GB}, disk: {free: 228*GB, total: 438*GB}}};
    assert.deepStrictEqual(machine_facts(remote).map(v => `${v.label} ${v.value} ${v.small}`.trim()), ['CPU 40%', 'Memory 41 GB of 62 GB', 'Disk 210 GB of 438 GB']);
    assert.deepStrictEqual(machine_facts(remote).map(v => v.whole === true), [false, true, true], 'a phone keeps a size\'s whole');
    assert.deepStrictEqual(machine_facts(Object.assign({}, remote, {phase: 'away'})), [], 'none while it is away');
});

// "Memory 9.9 GB of 16 GB" on the page of a small program read as its own; only a title said
// that it was the whole remote's
test('a service\'s head says whose Memory it is, and a remote\'s own head does not', async function () {
    const machine_facts = await module_of('machine_facts');
    const remote_facts = await module_of('remote_facts');
    const machine = {cpu_busy: 0.4, mem: {free: 6e9, total: 16e9}, disk: {free: 5e11, total: 9e11}};
    const view = {name: 'laptop', phase: 'online', left_at: null, machine};
    const requests = {label: 'Requests', value: '2', small: 'served', share: null, title: ''};
    const of_service = [requests, ...machine_facts(view)];
    assert.deepStrictEqual(await labels_of(of_service), ['Requests', 'CPU of laptop', 'Memory of laptop', 'Disk of laptop']);
    assert.deepStrictEqual(await labels_of(remote_facts(view, null)), ['CPU', 'Memory', 'Disk']);

    // The slim row has room for its name once, before the first of its numbers
    const said = await slim_of(of_service);
    assert.match(said, /^Requests 2 laptop CPU 40% Mem \S+ GB Disk \S+ GB$/);
    assert.match(await slim_of(remote_facts(view, null)), /^CPU 40% Mem \S+ GB Disk \S+ GB$/);
});

// "3 remotes 127.0.0.1:41337" ran out of the card on a database's page
test('a note too long to stand beside its value has a line of its own in a head', async function () {
    const pane = await module_of('databases_pane');
    const server = {name: 'postgresql-1', engine: 'postgresql', version: '17', remote: 'vps1', title: 'vps1', online: false, read_at: Date.UTC(2026, 10, 20, 19, 0), phase: 'up', port: 41337, forwards: [], databases: []};
    const page = Object.assign(component_drive(pane, {place: {page: 'database', server: 'postgresql-1', database: 'shop'}, state: {}}), {view: {servers: [server], machines: [], public: null}});
    assert.deepStrictEqual(page.open_facts.map(v => [v.label, v.small !== '', v.under]), [['Size', true, true], ['Tables', true, true], ['Access', true, true]]);

    const html = await renderToString(createSSRApp(await module_of('item_facts'), {facts: page.open_facts}));
    assert.match(html, /<small class="mono under">127\.0\.0\.1:41337<\/small>/);
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n\.item-facts dd small\.under \{\n {4}display: block;\n/);
});

// On a window of 1280 px a service's name was squeezed to a letter a line, its numbers over it
test('a head with four numbers or more has them under its name in a wider head than one with three', async function () {
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    const rules = /\n@container item-card \(min-width: 72\.01rem\) and \(max-width: 90rem\) \{\n([^]*?)\n\}\n/.exec(css)[1];
    assert.match(rules, /\.item-top:has\(> \.item-facts > :nth-child\(4\)\) \{\n {8}flex-wrap: wrap;/);
    assert.match(rules, /\.item-facts:has\(> :nth-child\(4\)\) \{[^}]*\n {8}order: 3;\n {8}width: calc\(100% \+ 13px\);/);
});

// What a head's facts are called, as it draws them
async function labels_of(facts)
{
    const html = await renderToString(createSSRApp(await module_of('item_facts'), {facts}));
    return Array.from(html.matchAll(/<dt>(.*?)<\/dt>/g), v => text_of(v[1]));
}

// The numbers of a head folded into its slim row, as they are read
async function slim_of(facts)
{
    const html = await renderToString(createSSRApp(await module_of('item_slim'), {icon: '', name: 'tasks', state: {tone: 'run', text: 'running'}, facts, tabs: [], tab: 'overview'}));
    return text_of(/<span class="item-slim-facts">([\s\S]*?)<nav /.exec(html)[1]);
}

function text_of(html)
{
    return html.replace(/<!--.*?-->/g, '').replace(/<\/span><span/g, '</span> <span').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}
