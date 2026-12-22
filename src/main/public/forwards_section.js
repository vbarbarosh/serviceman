import CATEGORIES from './categories.js';
import data_table from './data_table.js';
import format_bps from './format_bps.js';
import format_bytes from './format_bytes.js';
import format_ms_ago from './format_ms_ago.js';
import forward_end_text from './forward_end_text.js';
import forward_form from './forward_form.js';
import forward_now_said from './forward_now_said.js';
import forwards_write from './forwards_write.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import remote_title_of from './remote_title_of.js';
import state_folder_of from './state_folder_of.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

// A port or a socket of one machine, brought to another: `from` is where the service is, `to`
// is where it shows up. The machine at `to` listens; each connection is carried over its link
// to serviceman, and over the other machine's link to `from`.
// No ssh, no key: the links are already up, and the socket stays while one of them redials.
// The machine at `to` may be serviceman itself, which then listens in place of an agent.
//
// Emits: saved, each time the forwards are written, for the page to read how they stand now
const forwards_section = {
    template: `
<div class="forwards">
    <page-head category="forwards" :count="forwards.length">
        <template #acts>
            <button type="button" class="primary" @click="click_new_forward"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New forward</button>
        </template>
        <template #how>
            <p>A port or a socket file of one machine, brought to another, as <code>ssh -L</code> brings one: <code>vps1 → laptop</code> is a service on vps1 that shows up on the laptop. The machine on the right listens — a socket only the agent's user may open, or a port on its loopback — and each connection goes straight to the agent of the machine on the left, over the tailnet, and on to the service there; serviceman carries none of it. An agent too old for that, or a machine whose agent cannot be reached that way, rides both machines' links through serviceman instead. No ssh and no key: the agents are already there. When both are one machine, an app of this host opened on the laptop by <code>localhost</code> say, its agent joins the two itself. While a link is down the socket stays, and a connection to it is closed at once. It may show up on this host, where serviceman runs, with no agent: serviceman listens itself, and a socket lands in its state dir, <code>{{ state_folder }}/</code>.</p>
        </template>
    </page-head>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="columns" :rows="forwards_shown" :rows_all="forwards" :total="forwards.length" row_key="label" :under="[]" :note="note" :note_bad="bad" :row_class="row_class" framed :foot="foot" :empty_icon="FORWARDS_ICON" empty_title="No forwards yet" empty="Bring a port or a socket of one machine to another: a database on a server, say, answered on the laptop.">
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Find a forward, a machine or a port" aria-label="Find a forward by its name, its machines or its ports" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    <span v-if="(chip.dot !== null)" class="dot" :class="chip.dot"/>
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_forward"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New forward</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'label')" :icon="FORWARDS_ICON" :name="row.label" :line="line_of(row)" :tone="(said_of(row).bad ? 'bad' : '')"/>
            <template v-else-if="(column.key === 'from')"><b>{{ title_of(row.from.remote) }}</b>{{ port_alone(row.from) ? ':' : ' ' }}<code>{{ forward_end_text(row.from) }}</code></template>
            <template v-else-if="(column.key === 'to')"><b>{{ place_of(row.to) }}</b>{{ port_alone(row.to) ? ':' : ' ' }}<code :title="(row.at === null ? '' : row.at)">{{ forward_end_text(row.to, state_folder) }}</code></template>
            <template v-else-if="(column.key === 'speed')"><span class="fwd-speed" :class="{muted: idle(row)}">{{ speed_text(row) }}</span> <svg class="fwd-spark" viewBox="0 0 80 18" width="56" height="18" preserveAspectRatio="none" :aria-label="('the last ' + history_minutes(row) + ' minutes')"><polyline class="back" :points="spark(row, row.history_back)"/><polyline class="sent" :points="spark(row, row.history_sent)"/></svg></template>
            <span v-else-if="(column.key === 'through')" class="muted">{{ through_text(row) }}</span>
            <state-pill v-else-if="(column.key === 'now')" :tone="pill_of(row)" :text="said_of(row).word"/>
        </template>
        <template #actions="{row, ask}">
            <button v-if="row.off" type="button" :disabled="busy" @click="turn(row, true)">Listen again</button>
            <button v-else type="button" title="It listens no more, and keeps its two ends for later" :disabled="busy" @click="turn(row, false)">Set aside</button>
            <button type="button" class="danger" :disabled="busy" @click="ask('Forget ' + row.label + '? It stops listening, and what goes through it now is cut.', 'Forget it', () => drop(row))">Forget it…</button>
        </template>
        <template #page="{row}">
            <forward-form :key="row.label" :forward="row" :state="state" @cancel="leave" @saved="saved"/>
        </template>
    </data-table>
    <under-page :at="['new']" name="New forward">
        <forward-form :state="state" @cancel="leave" @saved="made"/>
    </under-page>
</div>
`,
    components: {'data-table': data_table, 'forward-form': forward_form, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'under-page': under_page},
    props: ['state'],
    emits: ['saved'],
    data: function () {
        return {note: '', bad: false, busy: false, filter: '', show: 'all', FORWARDS_ICON: CATEGORIES.find(v => v.key === 'forwards').icon};
    },
    computed: {
        forwards: function () {
            return this.state.forwards || [];
        },
        // Its name over who asked for it or what is wrong, from, to, how fast, through what, its
        // state; on a phone from and to share a line
        columns: function () {
            return [
                {key: 'label', label: 'Name'},
                {key: 'from', label: 'From', fold: 6},
                {key: 'to', label: 'To', fold: 5},
                {key: 'through', label: 'Through', fold: 3, phone: 'hide'},
                {key: 'speed', label: 'Speed', fold: 4, phone: 'hide'},
                {key: 'now', label: 'Status', phone: 'state'},
            ];
        },
        chips: function () {
            return [
                {value: 'all', label: 'All', dot: null, count: this.forwards.length},
                {value: 'on', label: 'Active', dot: 'running', count: this.forwards.filter(v => (this.said_of(v).dot === 'running')).length},
                {value: 'bad', label: 'Needs you', dot: 'failed', count: this.forwards.filter(v => this.said_of(v).bad).length},
            ];
        },
        // The forwards the chips and the find box leave
        forwards_shown: function () {
            const wanted = this.filter.toLowerCase();
            return this.forwards.filter(function (v) {
                if (((this.show === 'on') && ((this.said_of(v).dot === 'running') === false)) || ((this.show === 'bad') && (this.said_of(v).bad === false))) {
                    return false;
                }
                return (wanted === '') || `${v.label} ${this.title_of(v.from.remote)} ${forward_end_text(v.from)} ${this.place_of(v.to)} ${forward_end_text(v.to, this.state_folder)}`.toLowerCase().includes(wanted);
            }, this);
        },
        // The footer: how many, how many listen, how many are wrong
        foot: function () {
            const listening = this.forwards.filter(v => (this.said_of(v).dot === 'running')).length;
            const wrong = this.forwards.filter(v => this.said_of(v).bad).length;
            const out = [{text: `${this.forwards.length} ${(this.forwards.length === 1) ? 'forward' : 'forwards'}`, tone: ''}, {text: `${listening} listening`, tone: ''}];
            if (wrong > 0) {
                out.push({text: `${wrong} not listening`, tone: 'bad'});
            }
            return out;
        },
        machines: function () {
            return this.state.remotes;
        },
        state_folder: function () {
            return state_folder_of(this.state);
        },
    },
    methods: {
        forward_end_text,
        // Its state as the line says it: {dot, word, bad, problem}
        said_of: function (item) {
            return forward_now_said(item, this.machines);
        },
        // What stands in its way now, in full, where its word on the line does not say it all;
        // null when nothing does
        problem_of: function (item) {
            return this.said_of(item).problem;
        },
        // A forward that does not listen is edged red; one set aside is struck through
        row_class: function (item) {
            return (this.said_of(item).bad ? ['dt-bad'] : []).concat(item.off ? ['off'] : []);
        },
        // The line under its name: what is wrong, else who asked for it and what it is part of
        line_of: function (item) {
            const wrong = this.wrong_text(item);
            if (wrong !== '') {
                return wrong;
            }
            const parts = [];
            if (item.by !== null) {
                parts.push(`by ${item.by.label}${item.by.revoked ? ' (revoked)' : ''}`);
            }
            if (item.service !== null) {
                parts.push(`part of ${item.service}`);
            }
            if ((item.database !== null) && (item.database !== undefined)) {
                const opened = ((item.to.host === null) || (item.to.host === undefined)) ? '' : `its public port${item.tls ? ', TLS' : ''}, `;
                parts.push(`${opened}part of ${item.database}, on Databases`);
            }
            return parts.join(' · ');
        },
        pill_of: function (item) {
            return {running: 'run', failed: 'bad', starting: 'busy', stopping: 'busy'}[this.said_of(item).dot] || 'idle';
        },
        // What stands in its way now, else the last failure, else nothing
        wrong_text: function (item) {
            const problem = this.problem_of(item);
            if (problem !== null) {
                return problem;
            }
            return (item.error === null) ? '' : `last failure ${format_ms_ago(this.state.now - item.error_at)}: ${item.error}`;
        },
        idle: function (item) {
            return (item.speed_sent === 0) && (item.speed_back === 0);
        },
        // Each way, now: what went to the service and what came back, a second at a time
        speed_text: function (item) {
            return this.idle(item) ? 'idle' : `↑ ${format_bps(item.speed_sent)} ↓ ${format_bps(item.speed_back)}`;
        },
        history_minutes: function (item) {
            return Math.max(1, Math.round(item.history_back.length/12));
        },
        // One way's last ten minutes as a line; both ways share one scale, so they compare
        spark: function (item, values) {
            const top = Math.max(1, ...item.history_sent, ...item.history_back);
            const step = (80/Math.max(1, (HISTORY_LENGTH - 1)));
            const left = (80 - (values.length - 1)*step);
            return values.map((v, index) => `${(left + index*step).toFixed(1)},${(17 - (v/top)*16).toFixed(1)}`).join(' ');
        },
        through_text: function (item) {
            if (item.total === 0) {
                return 'nothing yet';
            }
            return `${item.open} open · ${item.total} in all · ↑ ${format_bytes(item.bytes_sent)} ↓ ${format_bytes(item.bytes_back)}`;
        },
        title_of: function (name) {
            return remote_title_of(this.machines, name);
        },
        place_of: function (forward_end) {
            return forward_end.here ? 'this host' : this.title_of(forward_end.remote);
        },
        // An end that is a port alone on its machine, written vps1:5432, the colon in the
        // page's own font; an address or a socket stands a space apart
        port_alone: function (forward_end) {
            return ((forward_end.socket === null) || (forward_end.socket === undefined)) && ((forward_end.host === null) || (forward_end.host === undefined));
        },
        click_new_forward: function () {
            page_under.open(['new'], 'New forward');
        },
        leave: function () {
            page_under.leave();
        },
        made: function () {
            page_under.leave();
            this.$emit('saved');
        },
        // One changed on its own page, which goes on under the label it has now
        saved: function (label) {
            page_under.rename(label);
            this.$emit('saved');
        },
        // Set aside for now, and put back later, without retyping either end
        turn: async function (item, on) {
            await this.forwards_write(function (forwards) {
                const found = forwards.find(v => label_of(v) === item.label);
                if (found === undefined) {
                    return;
                }
                if (on) {
                    delete found.off;
                }
                else {
                    found.off = true;
                }
            });
        },
        drop: async function (item) {
            await this.forwards_write(function (forwards) {
                const at = forwards.findIndex(v => label_of(v) === item.label);
                if (at !== -1) {
                    forwards.splice(at, 1);
                }
            });
        },
        forwards_write: async function (change) {
            this.busy = true;
            this.note = '';
            const problem = await forwards_write(change);
            this.busy = false;
            this.bad = (problem !== null);
            this.note = (problem === null) ? '' : problem;
            this.$emit('saved');
        },
    },
};

// The 5-second buckets the server keeps for a forward: ten minutes
const HISTORY_LENGTH = 120;

// A forward as the config file has it: one written before labels carries `name`
function label_of(forward)
{
    return (forward.label === undefined) ? forward.name : forward.label;
}

export default forwards_section;
