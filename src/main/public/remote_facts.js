import CHARTS_RANGES from './charts_ranges.js';
import chart_newest_of from './chart_newest_of.js';
import clock_of from './clock_of.js';
import head_spark from './head_spark.js';
import machine_shares from './machine_shares.js';
import share_of from './share_of.js';
import size_short from './size_short.js';

// The three a head says and charts, each charted as a share in % of a point of the machine's
// numbers, as History's CPU, Memory and All disks read the same point. CPU is said as that
// share; Memory and Disk as the size taken, of how much (size: the part and the whole of a
// point, in bytes).
const CHARTED = {
    CPU: {of: v => share_of(v.cpu, 1), size: null},
    Memory: {of: v => share_of(v.mem, v.mem_total), size: {part: v => v.mem, whole: v => v.mem_total}},
    Disk: {of: v => share_of(v.disk, v.disk_total), size: {part: v => v.disk, whole: v => v.disk_total}},
};

// How near to when a machine went the charts kept for it must end to be drawn as its last: they
// are kept as last read, which may be days before
const AWAY_KEPT_MS = 5*60000;

// A chart with nothing in it yet: the room of one, its scale's lines drawn, so the head does not
// jump when its points come
const SPARK_EMPTY = {line: '', area: '', last: null, least: null, most: null};

// A machine's CPU, Memory and Disk as its head's facts, from the one reading its head and History
// share (remote_page reads it once a tick): each the newest point of that reading, the number
// History's chart ends on, with the reading's range as a small chart under it; Memory and Disk
// as the size taken out of how much, Disk as all its disks together, as History's All disks. A
// value the newest points do not say, or say from too long ago, is —. Away, the reading before
// it went, dim, when serviceman read it then.
// Until the first reading lands, and where there is none (an agent before charts, a machine away
// that was not read before it went), the numbers its agent last said, each with its bar; away,
// dim, with no bar.
//
//     view      a remote of the status: {phase, left_at, machine: {cpu_busy, mem, disk, disks}}
//     charts    the reading: {range, since, until, step_ms, points, away}; null for none; undefined
//               while the first is read, a chart's room left empty so the head does not jump
//     ->        [{label: 'Memory', value: '2.8 GB', small: 'of 8 GB', whole: true, share: 0.35,
//                 dim: false, title: '…', spark: null or head_spark's}, …]
function remote_facts(view, charts)
{
    const machine = view.machine;
    if ((machine === null) || (machine === undefined)) {
        return [];
    }
    if (charts === undefined) {
        return said_facts(view).map(v => Object.assign(v, {spark: SPARK_EMPTY}));
    }
    if (charts_drawn(view, charts) === false) {
        return said_facts(view).map(v => Object.assign(v, {spark: null}));
    }
    return Object.keys(CHARTED).map(v => read_fact(view, charts, v));
}

// One fact from the reading: its newest point said, and the range charted under it
function read_fact(view, charts, label)
{
    const of = CHARTED[label].of;
    const size = CHARTED[label].size;
    const point = chart_newest_of(charts, v => (of(v) !== null));
    const value = (point === null) ? null : of(point);
    const dim = (view.phase !== 'online');
    const spark = head_spark(charts, of);

    // What a chart's sizes are out of: its own last point's whole, however old that point is. A
    // machine that measures nothing now has a chart and no newest point
    const last = (spark === null) ? null : charts.points.findLast(v => (of(v) !== null));
    const range = CHARTS_RANGES.find(v => v.value === charts.range);
    const said = (range === undefined) ? charts.range : range.said;
    const when = dim ? `the ${said} before ${clock_of(charts.until)}` : `the last ${said}`;
    const span = (spark === null) ? 'nothing measured' : span_said(spark, size, last);
    return {
        label,
        value: value_said(value, size, point),
        small: small_of(size, point, dim),
        whole: (size !== null),
        share: (value === null) ? null : value/100,
        dim,
        title: `${label}${(label === 'Disk') ? ', all its disks together' : ''}, ${when}: ${span} (its lines at ${lines_said(size, last)})`,
        spark: (spark === null) ? SPARK_EMPTY : spark,
    };
}

// A fact's number: CPU's share, Memory's and Disk's size taken; — for none
function value_said(value, size, point)
{
    if (value === null) {
        return '—';
    }
    return (size === null) ? `${Math.round(value)}%` : size_said(size.part(point));
}

// What a fact says beside its number: out of how much, and away, CPU's when it was measured
function small_of(size, point, dim)
{
    if (point === null) {
        return '';
    }
    if (size === null) {
        return dim ? `at ${clock_of(point.at)}` : '';
    }
    return `of ${size_short(size.whole(point))}`;
}

// The least and the most of a chart, as its number is said: 23%, 4 to 97%, 21 to 38 GB, 512 MB
// to 1.2 GB; a size out of the whole of the chart's last point
function span_said(spark, size, point)
{
    if (size === null) {
        const least = Math.round(spark.least);
        const most = Math.round(spark.most);
        return (least === most) ? `${most}%` : `${least} to ${most}%`;
    }
    const whole = size.whole(point);
    const least = size_short(spark.least/100*whole);
    const most = size_short(spark.most/100*whole);
    if (least === most) {
        return most;
    }
    const unit = / [A-Z]+$/;
    return (least.match(unit)[0] === most.match(unit)[0]) ? `${least.replace(unit, '')} to ${most}` : `${least} to ${most}`;
}

// Where a chart's dashed lines stand, the top and the middle: 100% and 50%, or a size's whole
// and its half
function lines_said(size, point)
{
    if ((size === null) || (point === null)) {
        return '100% and 50%';
    }
    const whole = size.whole(point);
    return `${size_short(whole)} and ${size_short(whole/2)}`;
}

// Whether a reading is drawn: that of a machine away only when it ends where it went
function charts_drawn(view, charts)
{
    if (charts === null) {
        return false;
    }
    if (charts.away !== true) {
        return true;
    }
    return (typeof view.left_at === 'number') && (view.left_at - charts.until <= AWAY_KEPT_MS);
}

// The numbers the machine's agent last said in the status: online, each with its bar, Memory and
// Disk as the size taken out of how much; away, the last it said, dim, CPU with when it said it.
// Disk is all its disks together where the agent counts them, as the reading says it.
function said_facts(view)
{
    const machine = view.machine;
    const online = (view.phase === 'online');
    const shares = machine_shares(machine);
    const mem = machine.mem;
    const mem_used = (shares.memory === null) ? null : mem.total - mem.free;
    const disks = ((machine.disks === null) || (machine.disks === undefined) || (machine.disks.total > 0) === false) ? null : machine.disks;
    const disk_share = (disks === null) ? shares.disk : disks.used/disks.total;
    const disk_total = (disks === null) ? machine.disk.total : disks.total;
    const disk_used = (disks !== null) ? disks.used : ((shares.disk === null) ? null : machine.disk.total - machine.disk.free);
    const at = ((online === false) && (view.left_at !== null)) ? `at ${clock_of(view.left_at)}` : '';
    const title = online ? 'the whole machine, now' : 'the last it said, before it went away';
    return [
        {label: 'CPU', value: percent(shares.cpu), small: online ? '' : at, share: shares.cpu, dim: (online === false), title},
        {label: 'Memory', value: size_said(mem_used), small: (mem.total > 0) ? `of ${size_short(mem.total)}` : '', whole: true, share: shares.memory, dim: (online === false), title},
        {label: 'Disk', value: size_said(disk_used), small: (disk_total > 0) ? `of ${size_short(disk_total)}` : '', whole: true, share: disk_share, dim: (online === false), title},
    ];
}

// A share as a head says it, — for one not said
function percent(share)
{
    return (share === null) ? '—' : `${Math.round(share*100)}%`;
}

// A size as a head says it, — for one not said
function size_said(bytes)
{
    return (typeof bytes === 'number') ? size_short(bytes) : '—';
}

export default remote_facts;
