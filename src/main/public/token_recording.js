import cast_part from './cast_part.js';
import format_bytes from './format_bytes.js';
import format_playtime from './format_playtime.js';
import recording_lines from './recording_lines.js';
import recording_screen from './recording_screen.js';

const PLAY_ICON = '<path d="M7 4.5v15l12-7.5z"/>';
const PAUSE_ICON = '<path d="M8 5v14M16 5v14"/>';
const SPEEDS = [1, 2, 8];
// A frame that came later than this, the tab having been out of sight, moves the time no more
const FRAME_MAX_MS = 250;
// Parts held once read: the one played, and those beside it
const PARTS_HELD = 3;
// Marks nearer to each other than this share of the line are one
const MARKS = 400;

// The recording of a terminal a token joined, as serviceman made it: played on the terminal's own
// screen (recording_screen), the lines entered marked on the line it is moved along, and listed
// (recording_lines), each a way to its moment. A long one comes in parts, each read as it is come
// to.
//
//     token_id    whose terminal it was
//     use         the use that joined it, or a line entered in it, which it then opens at
const token_recording = {
    template: `
<div class="card tr-card">
    <div class="card-head">
        <h2>Recording</h2>
        <span v-if="(index !== null)" class="muted" :title="('in ' + index.dir)">{{ format_bytes(index.bytes) }}</span>
        <a v-if="(index !== null)" class="tr-save" :href="(url + '.cast')" download>Download</a>
    </div>
    <p v-if="(index === null)" class="card-body tr-none" :class="((bad || (not_recorded !== null)) ? 'bad' : 'muted')"><span v-if="is_reading" class="spin"/>{{ none_said }} <button v-if="may_ask" type="button" class="link" @click="read">Try again</button></p>
    <div v-else class="card-body">
        <p v-if="(not_recorded !== null)" class="tr-note bad">Some of it was not recorded: {{ not_recorded }}</p>
        <p v-if="(note !== '')" class="tr-note" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
        <p v-if="is_empty" class="tr-note muted">{{ index.open ? 'Nothing was shown in it yet.' : 'Nothing was shown in it.' }}</p>
        <div class="tr-bar">
            <button type="button" class="tr-play" :aria-label="(playing ? 'Pause' : 'Play')" :title="(playing ? 'Pause' : 'Play')" @click="click_play"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="(playing ? PAUSE_ICON : PLAY_ICON)"/></button>
            <div class="tr-line">
                <input type="range" min="0" :max="total" step="any" :value="moment" :style="{'--tr-share': share_of(moment)}" aria-label="Where in the recording" :aria-valuetext="time_said" @input="input_moment">
                <i v-for="share of marks" :key="share" :style="{'--tr-share': share}" aria-hidden="true"/>
            </div>
            <span class="tr-time">{{ time_said }}</span>
            <span class="dt-chips tr-speeds" role="group" aria-label="How fast it plays">
                <button v-for="value of SPEEDS" :key="value" type="button" class="chip" :class="{on: (value === speed)}" :aria-pressed="(value === speed)" @click="click_speed(value)">{{ value }}x</button>
            </span>
            <label class="check"><input type="checkbox" :checked="is_short" @change="change_short"> waits cut to {{ index.wait_ms/1000 }} s</label>
        </div>
        <div class="tr-play-room" :class="{'with-lines': (lines.length > 0)}">
            <recording-screen :part="part" :count="count"/>
            <recording-lines v-if="(lines.length > 0)" :lines="lines" :now="line_now" @pick="line_pick"/>
        </div>
        <p v-if="index.open" class="muted tr-open">The terminal is still open, and its recording goes on. <button type="button" class="link" @click="click_read_on">Read what came since</button></p>
    </div>
</div>
`,
    components: {'recording-lines': recording_lines, 'recording-screen': recording_screen},
    props: {
        token_id: {type: String, required: true},
        use: {type: Object, required: true},
    },
    data: function () {
        return {
            PAUSE_ICON,
            PLAY_ICON,
            SPEEDS,
            // What there is of it, as token_recording_read says it; null until it is read, and
            // for none
            index: null,
            // Why some of it, or all of it, could not be written
            not_recorded: null,
            is_reading: true,
            // What went wrong last: of all of it, or of a part
            bad: false,
            note: '',
            // The part on the screen, and the moment of it, in ms from the beginning: with the
            // waits shortened or as they were, as is_short says
            part: null,
            moment: 0,
            is_short: true,
            playing: false,
            speed: 1,
        };
    },
    computed: {
        // The use the terminal was joined with
        use_id: function () {
            return this.is_line ? this.use.terminal : this.use.id;
        },
        is_line: function () {
            return (typeof this.use.terminal === 'string');
        },
        // Whether there was ever anything of it to read
        is_recorded: function () {
            return this.is_line || (this.use.recorded !== null);
        },
        url: function () {
            return `/api/v1/tokens/${this.token_id}/uses/${this.use_id}/recording`;
        },
        // What is played goes by one of the two times everything in it has
        at: function () {
            return this.is_short ? 'short_ms' : 'ms';
        },
        // To the last thing shown, or the last line entered, if nothing answered it
        total: function () {
            if (this.index === null) {
                return 0;
            }
            return Math.max(this.index.parts[this.index.parts.length - 1][`to_${this.at}`], ...this.lines.slice(-1).map(v => v.moment));
        },
        // One part, and it shows nothing
        is_empty: function () {
            return (this.part !== null) && (this.part.events.length === 0) && (this.index.parts.length === 1);
        },
        // How many events of the part there were by now
        count: function () {
            return (this.part === null) ? 0 : count_by(this.part.events, this.at, this.moment);
        },
        part_wanted: function () {
            const {parts} = this.index;
            return parts[Math.max(0, count_by(parts, `from_${this.at}`, this.moment) - 1)];
        },
        lines: function () {
            return (this.index === null) ? [] : this.index.lines.map(v => Object.assign({moment: v[this.at]}, v));
        },
        // The line entered last by now
        line_now: function () {
            const line = this.lines.findLast(v => ((v.moment !== null) && (v.moment <= this.moment)));
            return (line === undefined) ? null : line;
        },
        marks: function () {
            const shares = this.lines.filter(v => (v.moment !== null)).map(v => Math.round(this.share_of(v.moment)*MARKS)/MARKS);
            return Array.from(new Set(shares));
        },
        time_said: function () {
            return `${format_playtime(this.moment)} / ${format_playtime(this.total)}`;
        },
        // Whether there may be something to play when it is asked again
        may_ask: function () {
            return (this.is_reading === false) && (this.bad || (this.is_recorded && (this.use.outcome === 'open')));
        },
        // Why there is nothing to play
        none_said: function () {
            const {use} = this;
            if (this.is_reading) {
                return 'reading the recording…';
            }
            if (this.bad) {
                return `The recording could not be read: ${this.note}`;
            }
            if (use.outcome === 'refused') {
                return 'None: it was refused, and no terminal was opened.';
            }
            if (this.not_recorded !== null) {
                return `Not recorded: ${this.not_recorded}. The terminal itself went on, and the lines entered in it are in the history.`;
            }
            if (use.outcome === 'open') {
                return 'Nothing of it is recorded yet.';
            }
            if (this.is_recorded === false) {
                return (use.outcome === 'failed') ? 'None: no terminal was opened.' : 'None: it was joined before terminals were recorded.';
            }
            return 'Kept no more: recordings take 10 GB at most, and the oldest go first.';
        },
    },
    watch: {
        // One that was only just joined is recorded once its machine answered
        is_recorded: function () {
            this.read();
        },
        // Closed while it was looked at: the rest of it is there now
        'use.outcome': function () {
            return (this.index === null) ? this.read() : this.read_on();
        },
    },
    methods: {
        format_bytes,
        share_of: function (moment) {
            return (this.total === 0) ? 0 : moment/this.total;
        },
        // What there is of it, and its first moment, or that of the line whose page this is
        read: async function () {
            if (this.is_recorded === false) {
                this.is_reading = false;
                return;
            }
            this.is_reading = true;
            this.bad = false;
            if (await this.index_read() === false) {
                return;
            }
            const line = this.lines.find(v => (v.id === this.use.id));
            if ((line !== undefined) && (line.moment === null)) {
                this.note = 'The part of the recording this line is in is gone: the oldest go first.';
            }
            this.moment = ((line === undefined) || (line.moment === null)) ? 0 : line.moment;
            await this.part_read();

            // Not on an empty screen
            if ((this.part !== null) && (this.count === 0) && (this.part.events.length > 0)) {
                this.moment = this.part.events[0][this.at];
            }
        },
        // False when there is none, or it could not be read
        index_read: async function () {
            try {
                const answer = await fetch(this.url, {cache: 'no-store'});
                const body = await answer.json();
                if ((answer.ok === false) && (answer.status !== 404)) {
                    throw new Error(body.error);
                }
                this.index = answer.ok ? body : null;
                this.not_recorded = body.not_recorded;
                this.bad = false;
                this.note = '';
                return answer.ok;
            }
            catch (error) {
                this.bad = true;
                this.note = error.message;
                return false;
            }
            finally {
                this.is_reading = false;
            }
        },
        // The part the moment is in, on the screen: the last one asked for, whatever comes first
        part_read: async function () {
            const {part} = this.part_wanted;
            this.asked = part;
            if (this.parts_read.has(part) === false) {
                try {
                    const answer = await fetch(`${this.url}/${part}`, {cache: 'no-store'});
                    const text = await answer.text();
                    if (answer.ok === false) {
                        throw new Error(JSON.parse(text).error);
                    }
                    this.part_keep(part, cast_part(text, this.index.parts.find(v => (v.part === part)), this.index.wait_ms));
                }
                catch (error) {
                    if (this.asked === part) {
                        this.asked = null;
                        this.playing = false;
                        this.bad = true;
                        this.note = `This part of it could not be read: ${error.message}`;
                    }
                    return;
                }
            }
            if (this.asked === part) {
                this.asked = null;
                this.part = this.parts_read.get(part);
                if (this.bad) {
                    this.bad = false;
                    this.note = '';
                }
            }
        },
        part_keep: function (part, read) {
            this.parts_read.set(part, read);
            if (this.parts_read.size > PARTS_HELD) {
                this.parts_read.delete(this.parts_read.keys().next().value);
            }
        },
        seek: function (moment) {
            this.moment = Math.max(0, Math.min(this.total, moment));
            const coming = (this.asked === null) ? (this.part && this.part.part) : this.asked;
            if (this.bad || (coming !== this.part_wanted.part)) {
                this.part_read();
            }
        },
        play: function () {
            if (this.playing) {
                return;
            }
            this.playing = true;
            this.frame_at = null;
            this.frame = requestAnimationFrame(this.frame_come);
        },
        frame_come: function (now) {
            if (this.playing === false) {
                return;
            }
            const ms = (this.frame_at === null) ? 0 : Math.min(now - this.frame_at, FRAME_MAX_MS);
            this.frame_at = now;
            this.advance(ms);
            this.frame = requestAnimationFrame(this.frame_come);
        },
        // The time goes on, unless the next part is still being read. At the end of a terminal
        // that is open it goes on with what came since, if anything did.
        advance: async function (ms) {
            if (this.asked !== null) {
                return;
            }
            this.seek(this.moment + ms*this.speed);
            if (this.moment < this.total) {
                return;
            }
            const before = this.total;
            if (this.index.open) {
                await this.read_on();
            }
            if (this.total <= before) {
                this.playing = false;
            }
        },
        // What came since it was read: the last part is longer, and there may be more of them
        read_on: async function () {
            const last = this.index.parts[this.index.parts.length - 1].part;
            this.asked = last;
            if (await this.index_read()) {
                this.parts_read.delete(last);
                await this.part_read();
            }
            else if (this.asked === last) {
                this.asked = null;
            }
        },
        click_play: function () {
            if (this.playing) {
                this.playing = false;
                return;
            }
            if (this.moment >= this.total) {
                this.seek(0);
            }
            this.play();
        },
        click_speed: function (value) {
            this.speed = value;
        },
        line_pick: function (line) {
            this.seek(line.moment);
            this.play();
        },
        click_read_on: function () {
            return this.read_on();
        },
        input_moment: function (event) {
            this.seek(Number(event.target.value));
        },
        // The same moment by the other time: as far past the event before it, or up to the next
        change_short: function () {
            const {events} = this.part || {events: []};
            const [before, after] = [events[this.count - 1], events[this.count]];
            const passed = (before === undefined) ? 0 : this.moment - before[this.at];
            this.is_short = (this.is_short === false);
            const moment = (before === undefined) ? 0 : before[this.at] + passed;
            this.seek((after === undefined) ? moment : Math.min(moment, after[this.at]));
        },
    },
    created: function () {
        // The parts read, by their names, and the one being read, null for none
        this.parts_read = new Map();
        this.asked = null;
        this.frame = null;
        this.frame_at = null;
        this.read();
    },
    unmounted: function () {
        this.playing = false;
        if (this.frame !== null) {
            cancelAnimationFrame(this.frame);
        }
    },
};

// How many of `items`, in order of their `name`, have it at `value` or before
function count_by(items, name, value)
{
    let from = 0;
    let to = items.length;
    while (from < to) {
        const middle = Math.floor((from + to)/2);
        if (items[middle][name] <= value) {
            from = middle + 1;
        }
        else {
            to = middle;
        }
    }
    return from;
}

export default token_recording;
