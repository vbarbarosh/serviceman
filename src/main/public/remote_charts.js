import chart_newest_of from './chart_newest_of.js';
import chart_scale_of from './chart_scale_of.js';
import chart_times_of from './chart_times_of.js';
import charts_range_switch from './charts_range_switch.js';
import clock_of from './clock_of.js';
import format_bps from './format_bps.js';
import overview_icons from './overview_icons.js';
import share_of from './share_of.js';
import size_short from './size_short.js';

const CHART_W = 1000;
const CHART_H = 100;
// The room a round time under a chart takes, with the gap to the next, in px: a chart as wide as
// a third of the page has four between its start and its end, a phone's three; those that would
// touch the start, the end or each other give way where they stand
const TICK_ROOM_PX = 100;
// How near two times under a chart may stand, in px, before one gives way
const TIMES_GAP_PX = 8;

// One chart each, from the numbers a point carries: its lines, how its scale is said (a share's
// top is 100%, the rest's the highest point rounded up, chart_scale_of) and how a value is said.
// Memory and All disks are drawn as a share and said as sizes (size: the part and the whole of a
// point, in bytes): the size taken, and on the scale's lines the whole and its half.
// A value the remote could not measure is null, and is a gap in its line. GPU is for a remote whose
// video card says how busy it is (kinds).
const OVERVIEW_CHARTS = [
    {key: 'cpu', label: 'CPU', icon: 'cpu', unit: 'share', text: percent_text, lines: [{name: 'busy', of: v => share_of(v.cpu, 1)}]},
    {key: 'gpu', label: 'GPU', icon: 'gpu', unit: 'share', text: percent_text, lines: [{name: 'busy', of: v => share_of(v.gpu, 1)}]},
    {key: 'mem', label: 'Memory', icon: 'memory', unit: 'share', size: {part: v => v.mem, whole: v => v.mem_total}, lines: [{name: 'used', of: v => share_of(v.mem, v.mem_total)}]},
    {key: 'disk', label: 'All disks', icon: 'database', unit: 'share', size: {part: v => v.disk, whole: v => v.disk_total}, lines: [{name: 'used', of: v => share_of(v.disk, v.disk_total)}]},
    {key: 'io', label: 'Disk I/O', icon: 'layers', unit: 'rate', text: format_bps, lines: [{name: 'read', of: v => number_of(v.disk_read)}, {name: 'write', of: v => number_of(v.disk_write)}]},
    {key: 'net', label: 'Network', icon: 'globe', unit: 'rate', text: format_bps, lines: [{name: 'in', of: v => number_of(v.net_in)}, {name: 'out', of: v => number_of(v.net_out)}]},
    {key: 'tcp', label: 'Connections', icon: 'link', unit: 'count', text: v => String(Math.round(v)), lines: [{name: 'tcp', of: v => number_of(v.tcp)}]},
    {key: 'ping', label: 'Ping', icon: 'pulse', unit: 'ms', text: v => `${Math.round(v)} ms`, lines: [{name: 'to serviceman', of: v => number_of(v.ping)}]},
];

// The remote's history, one chart per OVERVIEW_CHARTS entry it has, over the span picked in its own
// head, at its right end (charts_range_switch): History's alone, the remote's head charting its
// ten minutes whatever is picked. It reads nothing itself: the remote's page reads the numbers
// once a tick, its head's and these (remote_page in serviceman.js). The ten minutes are the head's
// own reading; a longer span is read every half minute, and its lines are drawn from that, but
// each chart's number is the newest point of the head's reading, at every span: the number at
// the head is the one each chart says, and both move at the head's rate. What was read stays on
// screen while the next is read, dimmed only while another span is on its way.
// The cursor follows the mouse over any chart, and every chart shows its value at that moment:
// the spike in one is read against the others.
// A chart says its scale on its lines, inside it: the top and the middle under their dashed
// lines, the line showing on around the words where it runs there. Under it, the start and the
// end, and round times between them with faint guides up through the lines, as many as the
// narrowest has room for; the time pointed at in a tag over them, those it would touch giving way.
//
//     charts    {range, data, now, error, old, loading}: the span picked; the remote's answer,
//               for it or, while it is on its way, for the span before; undefined before the first
//               answer, null for none; the head's reading, whose newest point each chart says,
//               the same answer as data at 10m (null or undefined: data's own newest); why there
//               is none, or why the one shown is not new; whether its agent is from before charts;
//               whether another span is on its way
//     @range   a span picked: '24h'
const remote_charts = {
    template: `
<section class="ov-charts" :class="{loading}" @mouseleave="hover_leave">
    <div class="ov-charts-head">
        <b>History</b>
        <span v-if="old" class="muted ov-charts-note">Needs agent 1.9+, has {{ (view.agent_version || 'an older one') }} <button type="button" class="link" @click="$emit('tab', 'configure')">Update →</button></span>
        <span v-else class="ov-charts-note"><span v-if="(note !== '')" :class="(((error === null) && (servermon_text === '')) ? 'muted' : 'bad')">{{ note }}</span></span>
        <charts-range-switch v-if="(old === false)" :view="view" :range="charts.range" @range="$emit('range', $event)"/>
    </div>
    <div v-if="((data !== null) || loading)" class="ov-chart-grid">
        <section v-for="chart in plots" :key="chart.key" class="card ov-chart">
            <div class="ov-chart-head">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" v-html="icons[chart.icon]"/>
                <b>{{ chart.label }}</b>
                <span class="ov-chart-value">
                    <template v-if="(values[chart.key] === null)">—</template>
                    <template v-else-if="(values[chart.key].length === 1)">{{ values[chart.key][0].said }}</template>
                    <template v-else><template v-for="(value, i) in values[chart.key]" :key="value.name"><template v-if="(i > 0)">{{ ' ' }}</template><span class="ov-key" :class="('ov-key-' + i)">{{ value.name }}</span> <span class="ov-said">{{ value.said }}</span></template></template>
                </span>
            </div>
            <div class="ov-chart-plot" @mousemove="hover">
                <i v-for="tick of ticks" :key="tick.at" class="ov-chart-guide" :style="{left: (tick.share*100 + '%')}"></i>
                <svg :viewBox="('0 0 ' + width + ' ' + height)" preserveAspectRatio="none" aria-hidden="true">
                    <path v-for="(path, i) in chart.paths" :key="i" :class="('ov-line-' + i)" :d="path" vector-effect="non-scaling-stroke"/>
                </svg>
                <span class="ov-chart-level">{{ chart.top }}</span>
                <span class="ov-chart-level ov-chart-half">{{ chart.half }}</span>
                <i class="ov-chart-cursor" :hidden="(cursor === null)" :style="{left: cursor}"></i>
            </div>
            <div class="ov-chart-foot muted">
                <span class="ov-chart-edge">{{ start }}</span>
                <span v-for="tick of ticks" :key="tick.at" class="ov-chart-tick" :style="{left: (tick.share*100 + '%')}">{{ tick.said }}</span>
                <span class="ov-chart-edge ov-chart-end">{{ end }}</span>
                <span v-if="(cursor !== null)" class="ov-chart-at" :style="{left: cursor}">{{ at }}</span>
            </div>
        </section>
    </div>
</section>
`,
    components: {'charts-range-switch': charts_range_switch},
    props: ['view', 'charts'],
    emits: ['range', 'tab'],
    data: function () {
        // hover_at: the moment under the mouse, null for none; plot_width: the narrowest chart's
        // width in px, as the page lays it out, for how many times fit under it
        return {hover_at: null, plot_width: 0};
    },
    computed: {
        icons: function () {
            return overview_icons;
        },
        width: function () {
            return CHART_W;
        },
        height: function () {
            return CHART_H;
        },
        // The answer drawn; null before the first and where there is none
        data: function () {
            return (this.charts.data === undefined) ? null : this.charts.data;
        },
        error: function () {
            return this.charts.error;
        },
        old: function () {
            return this.charts.old;
        },
        loading: function () {
            return this.charts.loading;
        },
        // What is said beside History: why there is nothing, or how old what is shown is
        note: function () {
            if (this.error !== null) {
                return this.error;
            }
            if (this.data === null) {
                return 'Loading…';
            }
            if (this.data.away) {
                return `offline, last data ${clock_of(this.data.until)}`;
            }
            if (this.servermon_text !== '') {
                return this.servermon_text;
            }
            if ((this.data.points.length === 0) && (this.data.range === '10m')) {
                return 'No data for 10 min';
            }
            return (this.data.points.length === 0) ? 'No data' : '';
        },
        // The numbers come from servermon on that remote: why they cannot, or ''
        servermon_text: function () {
            const {servermon} = this.view.machine;
            if ((this.view.phase !== 'online') || (servermon === null) || (servermon === undefined)) {
                return '';
            }
            if (servermon.state === 'off') {
                return 'No metrics: SERVICEMAN_LOG_DIR is not set';
            }
            if (servermon.state === 'silent') {
                return `No metrics: servermon ${(servermon.last_at === null) ? 'has no data' : `silent since ${clock_of(servermon.last_at)}`}`;
            }
            return '';
        },
        // The charts this remote has. Its last beat tells of its video card before the numbers are
        // read, so the charts stand where they will; a span may know of a card that is gone since
        kinds: function () {
            const points = (this.data === null) ? [] : this.data.points;
            const has_gpu = (typeof this.view.machine.gpu_busy === 'number') || points.some(v => (typeof v.gpu === 'number'));
            return OVERVIEW_CHARTS.filter(v => ((v.key !== 'gpu') || has_gpu));
        },
        // The lines and the top of the scale: drawn again when the numbers change, not when
        // the mouse moves
        plots: function () {
            const data = this.data;
            const points = (data === null) ? [] : data.points;
            return this.kinds.map(function (chart) {
                const scale = chart_scale_of(chart.unit, chart_most(chart, points));
                const paths = chart.lines.map(v => chart_path(v, points, data, scale.top));
                const levels = (chart.size === undefined) ? {top: scale.top_said, half: scale.half_said} : size_levels(chart.size, points);
                return {key: chart.key, label: chart.label, icon: chart.icon, top: levels.top, half: levels.half, paths};
            });
        },
        point: function () {
            return ((this.hover_at === null) || (this.data === null)) ? null : point_nearest(this.data, this.hover_at);
        },
        // The answer each chart's number is the newest point of: the head's reading, which is
        // the one drawn at 10m; the one drawn where the head has none
        now: function () {
            return ((this.charts.now === null) || (this.charts.now === undefined)) ? this.data : this.charts.now;
        },
        // Each chart's value: at the cursor, or the newest point that says it, as the head says
        // its numbers (chart_newest_of); null for none. Each line is said with its name where the
        // chart has more than one.
        values: function () {
            const out = {};
            const now = this.now;
            for (const chart of this.kinds) {
                const point = (this.point !== null) ? this.point : chart_newest_of(now, v => chart.lines.some(vv => vv.of(v) !== null));
                out[chart.key] = (point === null) ? null : chart.lines.map(function (line) {
                    const value = line.of(point);
                    if (value === null) {
                        return {name: line.name, said: '—'};
                    }
                    return {name: line.name, said: (chart.size === undefined) ? chart.text(value) : size_short(chart.size.part(point))};
                });
            }
            return out;
        },
        cursor: function () {
            return (this.point === null) ? null : `${chart_x(this.point.at + this.data.step_ms/2, this.data)/CHART_W*100}%`;
        },
        at: function () {
            if (this.point === null) {
                return '';
            }
            return clock_of(this.point.at, Date.now(), {seconds: (this.data.range === '10m')});
        },
        // The start, the end and the round times between them, the same under every chart
        times: function () {
            if (this.data === null) {
                return {start: '', end: '', ticks: []};
            }
            return chart_times_of(this.data, Math.max(1, Math.floor(this.plot_width/TICK_ROOM_PX)), Date.now());
        },
        start: function () {
            return this.times.start;
        },
        end: function () {
            return this.times.end;
        },
        ticks: function () {
            return this.times.ticks;
        },
    },
    methods: {
        hover: function (event) {
            if (this.data === null) {
                return;
            }
            const box = event.currentTarget.getBoundingClientRect();
            const share = Math.min(1, Math.max(0, (event.clientX - box.left)/box.width));
            this.hover_at = this.data.since + share*(this.data.until - this.data.since);
        },
        hover_leave: function () {
            this.hover_at = null;
        },
        // The narrowest chart's width, read again when the page is laid out anew: what fits it
        // fits the wide first one too, so the times are the same under every chart
        refresh_width: function () {
            const widths = Array.from(this.$el.querySelectorAll('.ov-chart-plot')).map(v => v.clientWidth);
            this.plot_width = (widths.length === 0) ? 0 : Math.min(...widths);
            this.refresh_times();
        },
        // Under each chart, times that would touch give way: the time pointed at first, which
        // stays inside the chart's width, then the start and the end, then the round times. A
        // round time crowded by the start, the end or another goes with its guide; one under the
        // time pointed at only hides while it is there.
        refresh_times: function () {
            for (const foot of this.$el.querySelectorAll('.ov-chart-foot')) {
                const guides = foot.previousElementSibling.querySelectorAll('.ov-chart-guide');
                const at = foot.querySelector('.ov-chart-at');
                const taken = [];
                if (at !== null) {
                    taken.push(at_place(at, foot.getBoundingClientRect()));
                }
                const kept = [];
                for (const edge of foot.querySelectorAll('.ov-chart-edge')) {
                    const box = edge.getBoundingClientRect();
                    edge.style.visibility = is_crowded(box, taken) ? 'hidden' : '';
                    kept.push(box);
                }
                const ticks = foot.querySelectorAll('.ov-chart-tick');
                for (let i = 0, end = ticks.length; i < end; ++i) {
                    const box = ticks[i].getBoundingClientRect();
                    const crowded = is_crowded(box, kept);
                    ticks[i].style.visibility = (crowded || is_crowded(box, taken)) ? 'hidden' : '';
                    if (guides[i] !== undefined) {
                        guides[i].style.visibility = crowded ? 'hidden' : '';
                    }
                    if (crowded === false) {
                        kept.push(box);
                    }
                }
            }
        },
    },
    mounted: function () {
        this.sizes = new ResizeObserver(this.refresh_width);
        this.sizes.observe(this.$el);
    },
    updated: function () {
        this.refresh_times();
    },
    unmounted: function () {
        this.sizes.disconnect();
    },
};

// The time pointed at, moved back inside its chart's width where it would stand past an edge:
// its box as it stands then
function at_place(at, edges)
{
    at.style.marginLeft = '';
    const box = at.getBoundingClientRect();
    const shift = Math.max(0, edges.left - box.left) + Math.min(0, edges.right - box.right);
    if (shift === 0) {
        return box;
    }
    at.style.marginLeft = `${shift}px`;
    return at.getBoundingClientRect();
}

// Whether a box stands nearer than TIMES_GAP_PX to any of others, side by side
function is_crowded(box, others)
{
    return others.some(v => (box.right + TIMES_GAP_PX > v.left) && (box.left - TIMES_GAP_PX < v.right));
}

// The point whose step holds a moment, or the nearest one to it
function point_nearest(data, at)
{
    let out = null;
    for (const point of data.points) {
        if ((out === null) || (Math.abs(point.at + data.step_ms/2 - at) < Math.abs(out.at + data.step_ms/2 - at))) {
            out = point;
        }
    }
    return out;
}

// The highest value a chart draws, 0 for none: its scale's top is rounded up from it
function chart_most(chart, points)
{
    let out = 0;
    for (const point of points) {
        for (const line of chart.lines) {
            const value = line.of(point);
            if ((value !== null) && (value > out)) {
                out = value;
            }
        }
    }
    return out;
}

// A size chart's scale as its lines say it: the whole of its newest point that says one, and its
// half; nothing where no point does
function size_levels(size, points)
{
    for (let i = points.length - 1; i >= 0; --i) {
        const whole = size.whole(points[i]);
        if ((typeof whole === 'number') && (whole > 0)) {
            return {top: size_short(whole), half: size_short(whole/2)};
        }
    }
    return {top: '', half: ''};
}

// One line as svg path: a new stroke after a gap of more than two steps, where the remote
// was off or its agent stopped; a point alone is a dot
function chart_path(line, points, data, top)
{
    let out = '';
    let prev_at = null;
    for (const point of points) {
        const value = line.of(point);
        if (value === null) {
            prev_at = null;
            continue;
        }
        const x = chart_x(point.at + data.step_ms/2, data);
        const y = (CHART_H - Math.min(1, Math.max(0, value/top))*CHART_H).toFixed(1);
        const broken = (prev_at === null) || (point.at - prev_at > 2.5*data.step_ms);
        out += broken ? `M${x} ${y}h0.1` : `L${x} ${y}`;
        prev_at = point.at;
    }
    return out;
}

function chart_x(at, data)
{
    return ((at - data.since)/(data.until - data.since)*CHART_W).toFixed(1);
}

function percent_text(value)
{
    return `${Math.round(value)}%`;
}

function number_of(value)
{
    return (typeof value === 'number') ? value : null;
}

export default remote_charts;
