import format_bytes from './format_bytes.js';
import format_day from './format_day.js';
import token_uses_sum from './token_uses_sum.js';

const HOUR_MS = 3600000;
// A day's bar and the gap beside it are this wide at least: narrower, a finger finds no day
const DAY_WIDTH = 11;
const [DAYS_MIN, DAYS_MAX] = [30, 90];

// How much a token was used, a bar a day up to today, as many days as there is room for, and the
// days before them a click away. A day picked shows its hours in the same place, and an hour can
// be picked in turn: the history under it is of what is picked. A bar pointed at or focused says
// its numbers in a box over what is below; the arrow keys go from bar to bar.
//
//     hours       its uses by hour (token_uses_sum)
//     now         the time now, in ms
//     day, hour   when the day and the hour picked begin, in ms, or null
//
// Emits: pick({day, hour})
const token_uses_chart = {
    template: `
<div ref="room" class="tu-chart">
    <p class="tu-chart-head"><span><b><span data-words="Uses&nbsp;per&nbsp;day Uses&nbsp;per&nbsp;hour">{{ ((day === null) ? 'Uses per day' : 'Uses per hour') }}</span></b> <span class="muted">{{ says }}</span></span><button v-if="(day !== null)" type="button" class="link" @click="click_all_days">All days</button><template v-else-if="(days.length > fits)"><button type="button" class="link" :disabled="(has_earlier === false)" @click="back += 1">Earlier</button><button type="button" class="link" :disabled="(back === 0)" @click="back -= 1">Later</button></template></p>
    <div class="tu-bars" role="group" :aria-label="((day === null) ? 'Uses per day' : ('Uses per hour, ' + format_day(day, now)))" @mouseleave="pointed = null" @keydown="keydown">
        <button v-for="(bar, i) of bars" :key="bar.from" type="button" class="tu-bar" :class="{on: (bar.from === hour), none: (bar.uses === 0), dim: ((hour !== null) && (bar.from !== hour))}" :aria-label="bar.label" :aria-pressed="(bar.from === hour)" :aria-disabled="(bar.uses === 0)" :tabindex="((i === stop) ? 0 : -1)" @mouseenter="pointed = i" @focus="focused(i, $event)" @blur="pointed = null" @click="click_bar(bar)"><i :style="{height: (bar.share*100).toFixed(1) + '%'}"/></button>
        <div v-if="(tip !== null)" class="tu-tip" :class="{open: (pointed !== null)}" :style="tip_style" aria-hidden="true">
            <p><b>{{ tip.name }}</b></p>
            <p>{{ uses_said(tip) }}</p>
            <p v-for="text of ((tip.uses > 0) ? tip.more : [])" :key="text" class="muted">{{ text }}</p>
        </div>
    </div>
    <p class="tu-axis muted"><span v-for="text of axis" :key="text">{{ text }}</span></p>
</div>
`,
    props: {
        hours: {type: Object, required: true},
        now: {type: Number, required: true},
        day: {type: Number, default: null},
        hour: {type: Number, default: null},
    },
    emits: ['pick'],
    data: function () {
        // fits: how many days there is room for
        // back: how many times Earlier was pressed: the days shown end that many rooms ago, the
        // first of them all beginning the last one
        // pointed: the bar under the pointer or the keys, by its place; said: the last one, which
        // the box goes on saying while it fades
        return {fits: DAYS_MIN, back: 0, pointed: null, said: null};
    },
    computed: {
        // When the first hour counted began
        first_ms: function () {
            const names = Object.keys(this.hours).sort();
            return (names.length === 0) ? this.now : Date.parse(`${names[0]}:00:00Z`);
        },
        // Every day from the first one it was used on to today, a month of them at least
        days: function () {
            const out = [];
            for (let i = 0; (i < DAYS_MIN) || (day_begins(this.now, 1 - i) > this.first_ms); i++) {
                out.unshift({from: day_begins(this.now, -i), to: day_begins(this.now, 1 - i)});
            }
            return out;
        },
        has_earlier: function () {
            return this.days.length > (this.back + 1)*this.fits;
        },
        // The days shown, or the hours of the day picked: 23 or 25 of them when the clocks change
        spans: function () {
            if (this.day === null) {
                const start = Math.max(0, this.days.length - (this.back + 1)*this.fits);
                return this.days.slice(start, start + this.fits);
            }
            const out = [];
            for (let ms = this.day; ms < day_begins(this.day, 1); ms += HOUR_MS) {
                out.push({from: ms, to: ms + HOUR_MS});
            }
            return out;
        },
        bars: function () {
            const bars = this.spans.map(v => Object.assign({}, v, token_uses_sum(this.hours, v.from, v.to)));
            const most = Math.max(1, ...bars.map(v => v.uses));
            return bars.map(function (bar) {
                const name = this.name_of(bar);
                const more = [count_said(bar.changes, 'change'), `${bar.refused.toLocaleString('en-US')} refused`, `${bar.failed.toLocaleString('en-US')} failed`, `${format_bytes(bar.in)} sent`, `${format_bytes(bar.out)} received`];
                return Object.assign(bar, {name, more, share: bar.uses/most, label: `${name}: ${this.uses_said(bar)}`});
            }, this);
        },
        // What stands beside the title: the day picked, and the busiest bar shown
        says: function () {
            const most = this.bars.reduce((best, v) => ((v.uses > best.uses) ? v : best));
            const at = (this.day === null) ? this.date_said(most.from) : hour_said(most.from);
            const text = (most.uses === 0) ? 'none' : `most ${most.uses.toLocaleString('en-US')}, ${at}`;
            return (this.day === null) ? text : `${this.date_said(this.day)}: ${text}`;
        },
        axis: function () {
            if (this.day !== null) {
                return ['00:00', '06:00', '12:00', '18:00', '24:00'];
            }
            return [this.date_said(this.spans[0].from), this.date_said(this.spans[this.spans.length - 1].from)];
        },
        // The one bar Tab stops at: the hour picked, or the last one with anything in it
        stop: function () {
            const picked = this.bars.findIndex(v => (v.from === this.hour));
            return (picked === -1) ? Math.max(0, this.bars.findLastIndex(v => (v.uses > 0))) : picked;
        },
        tip: function () {
            return ((this.said === null) || (this.said >= this.bars.length)) ? null : this.bars[this.said];
        },
        // Under the middle of its bar, and inside the chart at both ends
        tip_style: function () {
            const at = (this.said + 0.5)/this.bars.length*100;
            return {left: `${at}%`, transform: `translateX(-${at}%)`};
        },
    },
    watch: {
        pointed: function (i) {
            if (i !== null) {
                this.said = i;
            }
        },
    },
    methods: {
        format_day,
        uses_said: function (bar) {
            return (bar.uses === 0) ? '0 uses' : count_said(bar.uses, 'use');
        },
        // A day in a word or two: today, 9 Nov
        date_said: function (ms) {
            const date = new Date(ms);
            return (date.toDateString() === new Date(this.now).toDateString()) ? 'today' : `${date.getDate()} ${date.toLocaleString('en', {month: 'short'})}`;
        },
        name_of: function (bar) {
            return (this.day === null) ? format_day(bar.from, this.now) : `${hour_said(bar.from)}–${hour_said(bar.to)}`;
        },
        click_bar: function (bar) {
            if (bar.uses === 0) {
                return;
            }
            if (this.day === null) {
                this.pick({day: bar.from, hour: null});
            }
            else {
                this.$emit('pick', {day: this.day, hour: (this.hour === bar.from) ? null : bar.from});
            }
        },
        click_all_days: function () {
            this.pick({day: null, hour: null});
        },
        // Other bars take the place of these: the keys go on from them
        pick: async function (picked) {
            this.pointed = null;
            this.said = null;
            this.$emit('pick', picked);
            await this.$nextTick();
            this.bar_focus(this.stop);
        },
        // Come to by the keys, a bar says its numbers; a click has the pointer for that
        focused: function (i, event) {
            if (event.target.matches(':focus-visible')) {
                this.pointed = i;
            }
        },
        bar_focus: function (i) {
            this.$refs.room.querySelectorAll('.tu-bar')[i].focus({preventScroll: true});
        },
        keydown: function (event) {
            const at = (this.pointed === null) ? this.stop : this.pointed;
            const to = {ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: this.bars.length - 1}[event.key];
            if ((to !== undefined) && (to >= 0) && (to < this.bars.length)) {
                event.preventDefault();
                this.bar_focus(to);
            }
        },
        // Esc puts the box away; the pointer and the keys stay where they are
        keydown_page: function (event) {
            if (event.key === 'Escape') {
                this.pointed = null;
            }
        },
        resized: function () {
            const fits = Math.min(DAYS_MAX, Math.max(14, Math.floor(this.$refs.room.clientWidth/DAY_WIDTH)));
            if (fits !== this.fits) {
                this.fits = fits;
                this.back = 0;
            }
        },
    },
    mounted: function () {
        // On the next frame, as fold_table does: a chart drawn anew inside the observer's own
        // call is a loop to Chrome
        this.observer = new ResizeObserver(() => requestAnimationFrame(this.resized));
        this.observer.observe(this.$refs.room);
        this.resized();
        document.addEventListener('keydown', this.keydown_page);
    },
    unmounted: function () {
        this.observer.disconnect();
        document.removeEventListener('keydown', this.keydown_page);
    },
};

// Midnight here, `days` after the day `ms` is in
function day_begins(ms, days)
{
    const date = new Date(ms);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
}

function hour_said(ms)
{
    return `${String(new Date(ms).getHours()).padStart(2, '0')}:00`;
}

function count_said(count, word)
{
    return `${count.toLocaleString('en-US')} ${word}${(count === 1) ? '' : 's'}`;
}

export default token_uses_chart;
