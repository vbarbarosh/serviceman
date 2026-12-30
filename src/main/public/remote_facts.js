import CHARTS_RANGES from './charts_ranges.js';
import chart_newest_of from './chart_newest_of.js';
import clock_of from './clock_of.js';
import head_spark from './head_spark.js';
import machine_shares from './machine_shares.js';
import share_of from './share_of.js';
import size_short from './size_short.js';

// The three a machine's head says and charts, each charted as a share in % of a point of its
// numbers, as History's CPU, Memory and All disks read the same point. CPU is said as that share;
// Memory and Disk as the size taken, of how much (size: the part and the whole of a point, in
// bytes).
const CHARTED = {
    CPU: {of: v => share_of(v.cpu, 1), size: null},
    Memory: {of: v => share_of(v.mem, v.mem_total), size: {part: v => v.mem, whole: v => v.mem_total}},
    Disk: {of: v => share_of(v.disk, v.disk_total), size: {part: v => v.disk, whole: v => v.disk_total}},
};

// How near to when a machine went the charts kept for it must end to be drawn as its last: they
// are kept as last read, which may be days before
const AWAY_KEPT_MS = 5*60000;

// A chart with nothing in it yet: the room of one, so the head does not jump when its points come
const SPARK_EMPTY = {line: '', area: '', last: null, least: null, most: null};

// A machine's CPU, Memory and Disk for its head, from the one reading the head and History share
// (remote_page reads it once a tick): each the newest point of that reading, the number History's
// chart ends on, with the reading's range as a small chart beside it; Memory and Disk as the size
// taken out of how much, Disk as all its disks together, as History's All disks. A value the newest
// points do not say, or say from too long ago, is —. Of a machine away, the reading before it went,
// dim, when serviceman read it then. Until the first reading lands, and where there is none (an
// agent before charts, a machine away that was not read before it went), the numbers its agent last
// said.
//
//     view      a remote of the status: {phase, left_at, machine: {cpu_busy, mem, disk, disks}}
//     charts    the reading: {range, since, until, step_ms, points, away}; null for none; undefined
//               while the first is read, a chart's room left empty
//     ->        [{label: 'Memory', value: '2.8 GB', small: 'of 8 GB', dim: false, title: '…',
//                 spark: null or head_spark's}, …]
function remote_facts(view, charts)
{
    const machine = view.machine;
    if ((machine === null) || (machine === undefined)) {
        return [];
    }
    if (charts === undefined) {
        return said_facts(view, SPARK_EMPTY);
    }
    if (charts_drawn(view, charts) === false) {
        return said_facts(view, null);
    }
    return Object.keys(CHARTED).map(v => read_fact(view, charts, v));
}

// One fact from the reading: its newest point said, and the range charted beside it
function read_fact(view, charts, label)
{
    const of = CHARTED[label].of;
    const size = CHARTED[label].size;
    const point = chart_newest_of(charts, v => (of(v) !== null));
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
        value: (point === null) ? '—' : ((size === null) ? `${Math.round(of(point))}%` : size_said(size.part(point))),
        small: ((point === null) || (size === null)) ? '' : `of ${size_short(size.whole(point))}`,
        dim,
        title: `${label}${(label === 'Disk') ? ', all its disks together' : ''}, ${when}: ${span}`,
        spark: (spark === null) ? SPARK_EMPTY : spark,
    };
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
        return `${most} of ${size_short(whole)}`;
    }
    const unit = / [A-Z]+$/;
    const from = (least.match(unit)[0] === most.match(unit)[0]) ? least.replace(unit, '') : least;
    return `${from} to ${most} of ${size_short(whole)}`;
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

// The numbers the machine's agent last said in the status, Memory and Disk as the size taken out of
// how much, Disk as all its disks together where the agent counts them; of a machine away dim, the
// title saying since when
function said_facts(view, spark)
{
    const machine = view.machine;
    const online = (view.phase === 'online');
    const shares = machine_shares(machine);
    const mem = machine.mem;
    const mem_used = (shares.memory === null) ? null : mem.total - mem.free;
    const disks = ((machine.disks === null) || (machine.disks === undefined) || (machine.disks.total > 0) === false) ? null : machine.disks;
    const disk_total = (disks === null) ? machine.disk.total : disks.total;
    const disk_used = (disks !== null) ? disks.used : ((shares.disk === null) ? null : machine.disk.total - machine.disk.free);
    const title = online ? 'the whole machine, now' : ((typeof view.left_at === 'number') ? `the last it said, at ${clock_of(view.left_at)}` : 'the last it said');
    return [
        {label: 'CPU', value: (shares.cpu === null) ? '—' : `${Math.round(shares.cpu*100)}%`, small: '', dim: (online === false), title, spark},
        {label: 'Memory', value: size_said(mem_used), small: (mem.total > 0) ? `of ${size_short(mem.total)}` : '', dim: (online === false), title, spark},
        {label: 'Disk', value: size_said(disk_used), small: (disk_total > 0) ? `of ${size_short(disk_total)}` : '', dim: (online === false), title, spark},
    ];
}

// A size as a head says it, — for one not said
function size_said(bytes)
{
    return (typeof bytes === 'number') ? size_short(bytes) : '—';
}

export default remote_facts;
