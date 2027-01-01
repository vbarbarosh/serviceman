import clamp from './clamp.js';
import format_hours from './format_hours.js';
import read_repeat from './read_repeat.js';
import unread_note from './unread_note.js';
import uptime_days from './uptime_days.js';
import uptime_span_said from './uptime_span_said.js';
import uptime_summary from './uptime_summary.js';

const DAYS = 7;
const READ_EVERY_MS = 60000;
// The last band grows by itself between two readings, by less than a pixel at a time
const GROW_EVERY_MS = 10000;
// A band narrower than this is pointed at as if it were this wide, in pixels
const REACH = 5;
// What is drawn over the others, however short
const OVER = ['starting', 'failed'];

// When a service ran, slept, was starting, failed or was away, over the last seven days: a row a
// day, midnight to midnight in this browser's own time zone, today last, and at its end how long
// it ran that day. What a band was, from when to when and why, is said in a box under it: the
// pointer's, a tapped one's, or on the row that has the focus the arrows' (left and right walk
// the bands, up and down the days). The box fades and goes from band to band, and says the last one
// while it goes.
//
// It is read when the page opens, when the service's phase changes and every minute, from
// serviceman's own log (service_uptime_read); what was read stays while the next is read, and
// where that fails.
const service_uptime = {
    template: `
<section class="card uptime" aria-label="Uptime">
    <div class="card-head">
        <h2><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Uptime</h2>
        <span v-if="(data !== null)" class="uptime-sum muted" :title="summary">{{ summary }}</span>
    </div>
    <p v-if="is_unwritten" class="muted svc-none">{{ trouble }}</p>
    <unread-note v-else-if="((data === null) && (trouble !== ''))" :trouble="trouble" @again="load"/>
    <div v-else class="uptime-days" @keydown.esc="unpoint" @pointerleave="hovered = null">
        <div v-for="(day, i) in days" :key="day.since" class="uptime-day">
            <span class="uptime-label muted">{{ day.label }}</span>
            <span ref="tracks" class="uptime-track" role="slider" :tabindex="((i === row) ? 0 : -1)" :aria-label="day.title" aria-valuemin="0" :aria-valuemax="Math.max(0, day.spans.length - 1)" :aria-valuenow="((shown_day === day) ? day.spans.indexOf(shown) : 0)" :aria-valuetext="((shown_day === day) ? (box.when + ' · ' + box.said) : format_hours(day.ran_ms))" @blur="picked = null" @click="click_track($event, i)" @keydown="keydown_track($event, i)" @pointermove="pointermove_track($event, i)">
                <i v-for="hour of day.hours" class="uptime-hour" :style="{left: (hour + '%')}"/>
                <i v-for="band of day.bands" class="uptime-band" :class="band.state" :style="band_style(band)"/>
            </span>
            <span class="uptime-ran">{{ (day.ran_ms === 0) ? '' : format_hours(day.ran_ms) }}</span>
        </div>
        <div class="uptime-day uptime-axis muted" aria-hidden="true"><span class="uptime-hours"><span v-for="hour of [0, 6, 12, 18, 24]" :style="{left: (hour/24*100 + '%')}">{{ hour }}</span></span></div>
        <div class="uptime-over" :style="{'--at': box.row}" aria-hidden="true">
            <i class="uptime-on" :class="{open: (shown !== null)}" :style="box.on_style"/>
            <div class="ov-uptime-tip" :class="{open: (shown !== null)}" :style="box.tip_style"><b>{{ box.when }}</b><span v-for="line of box.said.split(' · ')" :key="line">{{ line }}</span></div>
        </div>
    </div>
</section>
`,
    components: {'unread-note': unread_note},
    props: {
        view: {type: Object, required: true},
    },
    data: function () {
        // data: the answer, null until there is one; trouble: why the last reading failed, or '';
        // is_unwritten: no log is written, and reading again brings nothing; now: serviceman's
        // clock; hovered, picked, pointed_last: a band, {day, since, state}, its day by its own
        // since; row: the day the Tab key goes to; read_at: when the answer came, by
        // performance.now()
        return {data: null, trouble: '', is_unwritten: false, now: Date.now(), hovered: null, picked: null, pointed_last: null, row: DAYS - 1, asked: 0, read_at: 0, stops: []};
    },
    computed: {
        // The last one is so still
        spans: function () {
            const spans = (this.data === null) ? [] : this.data.spans;
            return spans.map((v, i) => ((i < spans.length - 1) ? v : Object.assign({}, v, {until: Math.max(v.until, this.now)})));
        },
        days: function () {
            return uptime_days(this.spans, this.now, DAYS);
        },
        summary: function () {
            return uptime_summary(this.spans, this.days.reduce((sum, v) => sum + v.ran_ms, 0));
        },
        pointed: function () {
            return this.hovered ?? this.picked;
        },
        shown_day: function () {
            return (this.shown === null) ? null : this.days.find(v => (v.since === this.pointed.day));
        },
        shown: function () {
            return (this.pointed === null) ? null : span_of(this.days, this.pointed);
        },
        // What the box says and where it stands: under the middle of its band, inside the row at
        // both ends; and the ring around the band
        box: function () {
            const pointed = this.pointed ?? this.pointed_last;
            const span = (pointed === null) ? null : span_of(this.days, pointed);
            if (span === null) {
                return {row: 0, when: '', said: '', on_style: null, tip_style: null};
            }
            const row = this.days.findIndex(v => (v.since === pointed.day));
            const {since, until} = this.days[row];
            const left = (Math.max(span.since, since) - since)/(until - since)*100;
            const right = (Math.min(span.until, until) - since)/(until - since)*100;
            const at = clamp(0, 100, (left + right)/2);
            const on_width = `max(2px, ${right - left}%)`;
            return Object.assign({
                row: row + 1,
                on_style: {left: (span.state === 'starting') ? `calc(${right}% - ${on_width})` : `${left}%`, width: on_width},
                tip_style: {left: `${at}%`, transform: `translateX(-${at}%)`},
            }, uptime_span_said(this.spans, span.index, this.days[row], this.data.since));
        },
    },
    methods: {
        band_style,
        format_hours,
        unpoint: function () {
            this.hovered = null;
            this.picked = null;
        },
        // A tap anywhere else puts the box away
        unpick_outside: function (event) {
            if (this.$el.contains(event.target) === false) {
                this.picked = null;
            }
        },
        // A finger points by its tap alone: moving, it scrolls the page
        pointermove_track: function (event, i) {
            if (event.pointerType === 'mouse') {
                this.hovered = this.band_at(event, i);
            }
        },
        // The band tapped again is put away
        click_track: function (event, i) {
            const found = this.band_at(event, i);
            const is_same = (this.picked !== null) && (found !== null) && (this.picked.day === found.day) && (this.picked.since === found.since) && (this.picked.state === found.state);
            this.row = i;
            this.picked = is_same ? null : found;
        },
        keydown_track: function (event, i) {
            const {spans} = this.days[i];
            const at = spans.findIndex(v => (this.picked !== null) && (v.since === this.picked.since) && (v.state === this.picked.state));
            const last = spans.length - 1;
            const to = {ArrowLeft: (at === -1) ? last : (at - 1), ArrowRight: (at === -1) ? 0 : (at + 1), Home: 0, End: last}[event.key];
            const row = {ArrowUp: i - 1, ArrowDown: i + 1}[event.key];
            if ((to === undefined) && (row === undefined)) {
                return;
            }
            event.preventDefault();
            this.hovered = null;
            if (row !== undefined) {
                this.row = clamp(0, DAYS - 1, row);
                this.$refs.tracks[this.row].focus();
                return;
            }
            this.picked = (last === -1) ? null : pointed_of(this.days[i], spans[clamp(0, last, to)]);
        },
        // The band under the pointer, of several there the one drawn on top, then the narrowest;
        // null where there is none, today's hours to come
        band_at: function (event, i) {
            let best = null;

            const day = this.days[i];
            const box = event.currentTarget.getBoundingClientRect();
            const at = event.clientX - box.left;
            for (const span of day.spans) {
                const left = (Math.max(span.since, day.since) - day.since)/(day.until - day.since)*box.width;
                const right = (Math.min(span.until, day.until) - day.since)/(day.until - day.since)*box.width;
                const width = right - left;
                const room = Math.max(0, REACH - width)/2;
                const order = ((width < REACH) && OVER.includes(span.state)) ? (width - REACH) : width;
                if ((at >= left - room) && (at <= right + room) && ((best === null) || (order < best.order))) {
                    best = {span, order};
                }
            }
            return (best === null) ? null : pointed_of(day, best.span);
        },
        // Only the last answer asked for is shown
        load: async function () {
            let data = null;
            let trouble = '';
            let status = 0;

            const asked = ++this.asked;
            try {
                const answer = await fetch(`/api/v1/services/${encodeURIComponent(this.view.name)}/uptime?since=${uptime_days([], Date.now(), DAYS)[0].since}`, {cache: 'no-store'});
                const body = await answer.json();
                status = answer.status;
                if (answer.ok) {
                    data = body;
                }
                else {
                    trouble = body.error;
                }
            }
            catch (error) {
                trouble = `Failed to load uptime: ${error.message}`;
            }
            if (asked !== this.asked) {
                return;
            }
            this.trouble = trouble;
            this.is_unwritten = (status === 409);
            if (data !== null) {
                this.data = data;
                this.now = data.until;
                this.read_at = performance.now();
            }
        },
        // Nothing is known of the time since a reading failed
        grow: function () {
            if ((this.data !== null) && (this.trouble === '')) {
                this.now = this.data.until + Math.round(performance.now() - this.read_at);
            }
        },
        begin: function () {
            if (this.stops.length > 0) {
                return;
            }
            const {unpick_outside} = this;
            const timer = setInterval(this.grow, GROW_EVERY_MS);
            document.addEventListener('pointerdown', unpick_outside);
            function grow_stop() {
                clearInterval(timer);
                document.removeEventListener('pointerdown', unpick_outside);
            }
            this.stops = [read_repeat(READ_EVERY_MS, this.load), grow_stop];
            this.load();
        },
        end: function () {
            for (const stop of this.stops) {
                stop();
            }
            this.stops = [];
        },
    },
    watch: {
        pointed: function (value) {
            this.pointed_last = value ?? this.pointed_last;
        },
        'view.phase': function () {
            if (this.stops.length > 0) {
                this.load();
            }
        },
    },
    // Another tab of the service puts this one away, and it is read anew once it is back
    mounted: function () {
        this.begin();
    },
    activated: function () {
        this.begin();
    },
    deactivated: function () {
        this.end();
    },
    unmounted: function () {
        this.end();
    },
};

// A start ends where its band does: narrower than it is drawn, it lies over the sleep before it
// and not over the run it began
function band_style(band)
{
    return (band.state === 'starting') ? {right: `${100 - band.left - band.width}%`, width: `${band.width}%`} : {left: `${band.left}%`, width: `${band.width}%`};
}

function pointed_of(day, span)
{
    return {day: day.since, since: span.since, state: span.state};
}

// The span that was pointed at, among those read since; null when it is not there any more
function span_of(days, pointed)
{
    const day = days.find(v => (v.since === pointed.day));
    if (day === undefined) {
        return null;
    }
    return day.spans.find(v => (v.since === pointed.since) && (v.state === pointed.state)) ?? null;
}

export default service_uptime;
