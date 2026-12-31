import control_call from './control_call.js';
import data_table from './data_table.js';
import format_bytes from './format_bytes.js';
import format_day from './format_day.js';
import format_ms from './format_ms.js';
import format_ms_ago from './format_ms_ago.js';
import name_cell from './name_cell.js';
import page_under from './page_under.js';
import state_pill from './state_pill.js';
import token_use_answer from './token_use_answer.js';
import token_use_did from './token_use_did.js';
import token_use_name from './token_use_name.js';
import token_use_page from './token_use_page.js';
import token_uses_chart from './token_uses_chart.js';
import token_uses_joined from './token_uses_joined.js';
import token_uses_sum from './token_uses_sum.js';
import under_page from './under_page.js';

const CLOCK_ICON = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>';
const READ_ICON = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>';
const CHANGE_ICON = '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>';
const TERMINAL_ICON = '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>';
// Rows read at a time
const ROWS = 50;
// How often the counts are asked again, for the uses since the rows were read
const EVERY_MS = 5000;
const DAY_MS = 24*3600*1000;
// How long the find box waits for the next letter
const FIND_WAIT_MS = 300;

// What a token was used for: how much, a bar a day (token_uses_chart), and every use of it, the
// newest first, one that came again and again added up on one row. The chips, the find box and a
// day or an hour picked in the chart leave a part of them; serviceman looks for it, page after
// page, since a program that polls makes a hundred thousand in a day. New uses are counted as
// they come and read on a click, so no row moves by itself; only an empty list fills on its own.
// A use opens its own page, at /tokens/<id>/<use>, with all there is to say of it
// (token_use_page).
//
//     token    the token, as GET /api/v1/tokens gives it
//
// Emits: used(at), when it was last used, each time its history is asked
const token_history = {
    template: `
<p v-if="(known === false)" :class="(bad ? 'bad' : 'muted')"><span v-if="(bad === false)" class="spin"/>{{ bad ? note : 'reading its history…' }}</p>
<data-table v-else class="tu-history" title="History" :columns="columns" :rows="rows" :rows_all="rows_all" :known="address_known" row_key="id" :name_of="token_use_name" :says_of="says_of" :row_class="row_class" :group="day_of" :under="[step]" :page_facts="false" :limit="rows.length" framed :total="total" :foot="foot" :empty_icon="CLOCK_ICON" :empty_title="((token.used_at === null) ? 'Not used yet' : 'Nothing kept yet')" :empty="empty_said">
    <template #head_acts><button v-if="(fresh > 0)" type="button" class="link" @click="read(false)">Show {{ fresh.toLocaleString('en-US') }} new</button></template>
    <template #tools>
        <token-uses-chart :hours="counts.hours" :now="now" :day="day" :hour="hour" @pick="picked"/>
        <input v-model.trim="find" type="search" placeholder="Find in the history" aria-label="Find a use by a word of it: a file, an address, an answer" spellcheck="false">
        <span class="dt-chips">
            <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" :aria-pressed="(chip.value === show)" @click="click_chip(chip)">
                {{ chip.label }}
                <span class="muted">{{ chip.count.toLocaleString('en-US') }}</span>
            </button>
        </span>
        <label class="check" title="The same command again within ten minutes is added to the row it has"><input v-model="each" type="checkbox" @change="read(false)"> each repeat on its own row</label>
    </template>
    <template #group_head="{group}">{{ group }}</template>
    <template #cell="{row, column}">
        <name-cell v-if="(column.key === 'command')" :icon="icon_of(row)" v-bind="command_of(row)" :line="line_of(row)" :tone="tone_of(row)"/>
        <span v-else-if="(column.key === 'when')" class="tu-when">{{ clock_said(row.at) }}<span v-if="(row.times > 1)" class="tu-times">×{{ row.times.toLocaleString('en-US') }} from {{ clock_said(row.since) }}</span></span>
        <span v-else-if="((column.key === 'remote') && (row.remote !== null))" class="tu-short" :title="row.remote">{{ row.remote }}</span>
        <state-pill v-else-if="(column.key === 'answer')" v-bind="token_use_answer(row)"/>
        <span v-else-if="((column.key === 'took') && (row.ms !== null))" class="muted">{{ format_ms(row.ms) }}</span>
        <span v-else-if="(column.key === 'from')" class="tu-short muted" :title="row.from">{{ row.from }}</span>
        <span v-else-if="(column.key === 'size')" class="muted">{{ size_of(row) }}</span>
    </template>
    <template #empty>{{ none_said }}</template>
    <template #foot_acts>
        <span v-if="busy" class="muted"><span class="spin"/>{{ looking_said }}</span>
        <button v-else-if="(before !== null)" type="button" @click="read(true)">Show older</button>
    </template>
    <template #page="{row}">
        <token-use-page :key="row.id" :token_id="token.id" :use="row" @read="use_read"/>
    </template>
</data-table>
<under-page v-if="(missing !== null)" :at="[step, missing]" name="A use" lost :trouble="missing_said"/>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'state-pill': state_pill, 'token-use-page': token_use_page, 'token-uses-chart': token_uses_chart, 'under-page': under_page},
    props: {
        token: {type: Object, required: true},
    },
    emits: ['used'],
    data: function () {
        return {
            CLOCK_ICON,
            // The rows read, the newest first, and where the next ones go on from, null at the end
            rows: [],
            before: null,
            // A use whose page was opened by its address and is not among the rows; and one that
            // is not in the history at all: its id, and what is said of it
            opened: null,
            missing: null,
            missing_said: '',
            // Its uses by hour, and where its lines are, as the last answer had them
            counts: {used_at: null, hours: {}},
            kept: {dir: '', bytes: 0, since_ms: null},
            // The same of the recordings of its terminals, `error` why they cannot be read
            terminals: {dir: '', bytes: 0, since_ms: null, error: null},
            known: false,
            // What is looked at: the chip, the words, the day and the hour picked, each apart
            show: 'all',
            find: '',
            each: false,
            day: null,
            hour: null,
            // How many of those the chip counts there were when the rows were read
            seen: 0,
            // The time as of the last answer, how far back a search looked, and the last one asked
            now: Date.now(),
            looked_ms: null,
            asked: 0,
            busy: false,
            bad: false,
            note: '',
            timer: null,
            find_timer: null,
        };
    },
    computed: {
        step: function () {
            return page_under.step_of(this.token.id);
        },
        url: function () {
            return `/api/v1/tokens/${this.token.id}/uses`;
        },
        // When; what it did, over the request itself, with all the room there is; where, and how
        // it was answered. The sizes go first where there is none, then where from. On a use's own
        // page its command is its name.
        columns: function () {
            return [
                {key: 'when', label: 'When'},
                {key: 'command', label: 'Command', clip: true, phone: 'row'},
                {key: 'remote', label: 'Machine', fold: 4, hide: v => (v.remote === null)},
                {key: 'answer', label: 'Answer', phone: 'state'},
                {key: 'took', label: 'Took', align: 'right', fold: 3, hide: v => (v.ms === null)},
                {key: 'from', label: 'From', fold: 2, phone: 'hide'},
                {key: 'size', label: 'Sent · back', align: 'right', fold: 1, phone: 'hide'},
            ];
        },
        rows_all: function () {
            return (this.opened === null) ? this.rows : this.rows.concat([this.opened]);
        },
        // The use the address names, null for none; the form that changes the token is no use
        use_asked: function () {
            const id = page_under.holds([this.step]) ? page_under.at[1] : undefined;
            return ((id === undefined) || (id === 'change')) ? null : id;
        },
        // False while the use the address names is still being read, or is said to be missing
        address_known: function () {
            return (this.use_asked === null) || this.rows_all.some(v => (v.id === this.use_asked));
        },
        // The time looked at, from and to in ms: the hour picked, the day, or all of it
        period: function () {
            if (this.hour !== null) {
                return {from: this.hour, to: this.hour + 3600000};
            }
            if (this.day !== null) {
                const date = new Date(this.day);
                return {from: this.day, to: new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()};
            }
            const first = Object.keys(this.counts.hours).sort()[0];
            return {from: (first === undefined) ? this.now : Date.parse(`${first}:00:00Z`), to: this.now + 3600000};
        },
        // From when on the counts are asked again: a day before the last hour there is, as what
        // began in an hour may end long after it, and is counted there then
        hours_from: function () {
            const last = Object.keys(this.counts.hours).sort().pop();
            return (last === undefined) ? 0 : Date.parse(`${last}:00:00Z`) - DAY_MS;
        },
        sum: function () {
            return token_uses_sum(this.counts.hours, this.period.from, this.period.to);
        },
        total: function () {
            return Object.values(this.counts.hours).reduce((sum, v) => sum + v.uses, 0);
        },
        chips: function () {
            return [
                {value: 'all', label: 'All', count: this.sum.uses},
                {value: 'changes', label: 'Changes', count: this.sum.changes},
                {value: 'refused', label: 'Refused', count: this.sum.refused},
                {value: 'failed', label: 'Failed', count: this.sum.failed},
            ];
        },
        // How many came since the rows were read, of those the chip leaves
        fresh: function () {
            return Math.max(0, this.chips.find(v => (v.value === this.show)).count - this.seen);
        },
        foot: function () {
            const since = (this.kept.since_ms === null) ? [] : [{text: `kept since ${date_said(this.kept.since_ms)}`, tone: ''}];
            return since.concat([{text: `${format_bytes(this.kept.bytes)} in ${this.kept.dir}`, tone: ''}], recordings_said(this.terminals));
        },
        empty_said: function () {
            const what = 'Every use of it is kept here: when, the command in full, how it was answered, how long it took and where it came from.';
            return (this.token.used_at === null) ? what : `It was last used ${format_ms_ago(Date.now() - Date.parse(this.token.used_at))}, before its uses were kept. From now on they are here: when, the command in full, how it was answered, how long it took and where it came from.`;
        },
        // Why there is no row: still looking, nothing like it, or gone since it was counted
        none_said: function () {
            if (this.busy) {
                return this.looking_said;
            }
            if ((this.find === '') && (this.chips.find(v => (v.value === this.show)).count > 0)) {
                return 'It was used then, and what for is kept no more: a history holds 256 MB, and the oldest of it goes first.';
            }
            return 'Nothing matches.';
        },
        looking_said: function () {
            return (this.looked_ms === null) ? 'looking…' : `looking… back to ${format_day(this.looked_ms, this.now)}, ${this.clock_said(this.looked_ms)}`;
        },
    },
    watch: {
        find: function () {
            clearTimeout(this.find_timer);
            this.find_timer = setTimeout(() => this.read(false), FIND_WAIT_MS);
        },
        use_asked: {
            immediate: true,
            handler: function (id) {
                this.use_open(id);
            },
        },
    },
    methods: {
        format_ms,
        token_use_answer,
        token_use_name,
        // The line under a use's name on its page: where and when it was, or what went wrong
        says_of: function (use) {
            const tone = this.tone_of(use);
            if (tone !== '') {
                return {text: this.line_of(use), tone};
            }
            const where = (use.remote === null) ? '' : `on ${use.remote}`;
            const said = [(typeof use.terminal === 'string') ? this.line_of(use) : where, `${format_day(use.at, this.now)}, ${this.clock_said(use.at)}`, `from ${use.from}`];
            return {text: said.filter(v => (v !== '')).join(' · '), tone};
        },
        icon_of: function (use) {
            if (['terminals', 'terminals_fenced'].includes(use.right)) {
                return TERMINAL_ICON;
            }
            return use.change ? CHANGE_ICON : READ_ICON;
        },
        // What it did and to what; of a line entered in a terminal the line itself, which is what
        // is looked for among the others
        command_of: function (use) {
            return (typeof use.terminal === 'string') ? {name: use.what, mono: true} : {name: token_use_did(use), what: use.what, mono: (use.did === null)};
        },
        // Under it: what went wrong, or the request as it was sent, or where a line was entered, or
        // why a terminal was not recorded
        line_of: function (use) {
            if (typeof use.terminal === 'string') {
                return `in the terminal ${use.asked.term} on ${use.remote}`;
            }
            if (['failed', 'refused'].includes(use.outcome)) {
                return [use.error, use.cut].filter(v => (v !== null)).join(': ') || `${use.method} ${use.path}`;
            }
            if (typeof use.not_recorded === 'string') {
                return `not recorded: ${use.not_recorded}`;
            }
            return (use.did === null) ? '' : `${(use.upgrade === null) ? use.method : 'WebSocket'} ${use.path}`;
        },
        tone_of: function (use) {
            return {refused: 'bad', failed: 'warn'}[use.outcome] || ((typeof use.not_recorded === 'string') ? 'warn' : '');
        },
        row_class: function (use) {
            return {bad: 'dt-bad', warn: 'dt-warn'}[this.tone_of(use)] || [];
        },
        size_of: function (use) {
            return (use.in === null) ? '' : `${format_bytes(use.in)} · ${format_bytes(use.out)}`;
        },
        day_of: function (use) {
            return format_day(use.at, this.now);
        },
        clock_said: function (at) {
            const date = new Date(at);
            return [date.getHours(), date.getMinutes(), date.getSeconds()].map(v => String(v).padStart(2, '0')).join(':');
        },
        click_chip: function (chip) {
            this.show = chip.value;
            this.read(false);
        },
        picked: function (picked) {
            this.day = picked.day;
            this.hour = picked.hour;
            this.read(false);
        },
        // The rows of what is looked at now, from the newest one, or the next ones after those
        // read. serviceman looks for a moment and answers with what it found, so this goes on
        // asking until there is a page of them; only the last question's rows are shown.
        read: async function (older) {
            let before = older ? this.before : null;
            let rows = older ? this.rows : [];

            const asked = ++this.asked;
            const wanted = rows.length + ROWS;
            const query = {show: this.show, find: this.find, each: this.each ? '1' : '0', tz: Intl.DateTimeFormat().resolvedOptions().timeZone};
            if (this.day !== null) {
                Object.assign(query, {from: this.period.from, to: this.period.to});
            }
            clearTimeout(this.find_timer);
            this.busy = true;
            this.bad = false;
            this.looked_ms = null;
            try {
                while (rows.length < wanted) {
                    const page = Object.assign({limit: wanted - rows.length}, query, (before === null) ? {} : {before});
                    const body = await control_call(`${this.url}?${new URLSearchParams(page)}`, 'GET');
                    if (asked !== this.asked) {
                        return;
                    }
                    this.counted(body);
                    this.known = true;
                    rows = token_uses_joined(rows, body.rows);
                    before = body.before;
                    this.looked_ms = body.looked_ms;

                    // What was there stays until there is something to take its place
                    if ((rows.length > 0) || (before === null)) {
                        this.rows = rows;
                        this.before = before;
                    }
                    if (before === null) {
                        break;
                    }
                }
                if (older === false) {
                    this.seen = this.chips.find(v => (v.value === this.show)).count;
                }
            }
            catch (error) {
                if (asked === this.asked) {
                    this.bad = true;
                    this.note = `its history could not be read: ${error.message}`;
                }
            }
            finally {
                if (asked === this.asked) {
                    this.busy = false;
                }
            }
        },
        // The hours an answer counts go over those there: one that was asked from an hour on has
        // no others
        counted: function (body) {
            this.counts = {used_at: body.counts.used_at, hours: Object.assign({}, this.counts.hours, body.counts.hours)};
            this.kept = body.kept;
            this.terminals = body.terminals;
            this.now = Date.now();
            this.$emit('used', body.counts.used_at);
        },
        // The counts alone, and how the uses still going on are now
        look_again: async function () {
            if ((document.visibilityState === 'hidden') || this.busy || (this.token.revoked_at !== null)) {
                return;
            }
            try {
                this.counted(await control_call(`${this.url}?limit=0&hours_from=${this.hours_from}`, 'GET'));
                if ((this.rows.length === 0) && (this.fresh > 0) && (this.find === '')) {
                    await this.read(false);
                }
                for (const row of this.rows.filter(v => (v.outcome === 'open')).slice(0, 5)) {
                    this.use_read((await control_call(`${this.url}/${row.id}`, 'GET')).use);
                }
                this.known = true;
            }
            catch {
                // serviceman may be restarting: asked again in a moment
            }
        },
        // A use read again on its own: its row says how it is now
        use_read: function (use) {
            const row = this.rows_all.find(v => (v.id === use.id));
            if (row !== undefined) {
                Object.assign(row, use);
            }
        },
        // A use's page opened by its address, or by Back: one that is not among the rows is read
        use_open: async function (id) {
            this.missing = null;
            if ((id === null) || this.rows_all.some(v => (v.id === id))) {
                return;
            }
            try {
                const body = await control_call(`${this.url}/${encodeURIComponent(id)}`, 'GET');
                this.opened = Object.assign(body.use, {times: 1, since: body.use.at});
            }
            catch (error) {
                if (this.use_asked === id) {
                    this.missing = id;
                    this.missing_said = error.message;
                }
            }
        },
    },
    created: function () {
        this.read(false);
        this.timer = setInterval(this.look_again, EVERY_MS);
    },
    unmounted: function () {
        clearInterval(this.timer);
        clearTimeout(this.find_timer);
        this.asked += 1;
    },
};

function date_said(ms)
{
    return new Date(ms).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
}

// How much the recordings of its terminals take and since when, for the foot; nothing for a token
// that joined none
function recordings_said(terminals)
{
    if (terminals.error !== null) {
        return [{text: `its terminals' recordings could not be read: ${terminals.error}`, tone: 'bad'}];
    }
    return (terminals.since_ms === null) ? [] : [{text: `its terminals recorded since ${date_said(terminals.since_ms)}: ${format_bytes(terminals.bytes)} in ${terminals.dir}`, tone: ''}];
}

export default token_history;
