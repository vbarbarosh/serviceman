import data_table from './data_table.js';
import door_form from './door_form.js';
import door_of from './door_of.js';
import door_routes_said from './door_routes_said.js';
import door_rule_state from './door_rule_state.js';
import door_rule_value from './door_rule_value.js';
import door_rules_write from './door_rules_write.js';
import door_said from './door_said.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

// A door, for a name's tile and the card that has none yet
const DOOR_ICON = '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/>';

// Every machine's door, and what comes in through it.
//
// A machine's agent carries requests in as well as out: whatever connects to `http.sock` beside
// the agent is answered by serviceman, wherever serviceman runs. That door stands on a public
// address — a web server on that machine in front of it — so what may be reached through it is
// said here, on the host, and never over there.
//
// A rule is a name and the service that answers it. The name is not the service's own address:
// a service keeps whatever it publishes, and a door adds a name rather than renaming anything.
const networking_pane = {
    template: `
<article id="detail" class="list doors">
    <page-head category="doors" :count="rules.length">
        <template #acts>
            <button type="button" class="primary" @click="click_new_door_name"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New door name</button>
        </template>
    </page-head>
    <!-- The names the doors answer, what needs you first -->
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="rule_columns" :rows="rules_shown" :rows_all="rules" :row_key="rule_key" :row_class="rule_class" :under="[]" :name_of="(v => v.host)" :says_of="(v => ({text: v.state.hint, tone: ({bad: 'bad', busy: 'warn'}[v.state.tone] || '')}))" :note="note" :note_bad="bad" framed :total="rules.length" :foot="foot" :empty_icon="DOOR_ICON" empty_title="No door names yet" empty="A door name is a public name a machine answers, and the service that takes it.">
        <template #empty_act><button type="button" class="primary" @click="click_new_door_name"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New door name</button></template>
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Find a name" aria-label="Find a door name by its name, machine or service" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    <span v-if="(chip.phase !== null)" class="dot" :class="chip.phase"/>
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #cell="{row, column, more}">
            <name-cell v-if="(column.key === 'host')" :icon="DOOR_ICON" :name="row.host" :line="(need(row) ? row.state.hint : '')" :tone="({bad: 'bad', busy: 'warn'}[row.state.tone] || '')" mono/>
            <template v-else-if="(column.key === 'machine')">{{ row.title }}</template>
            <template v-else-if="(column.key === 'service')"><span v-if="(row.service === '*')">the app whose address it is</span><template v-else>{{ row.service }}</template></template>
            <template v-else-if="(column.key === 'behind')"><state-pill v-if="(row.auth !== null)" tone="acc" :text="row.auth"/><span v-else-if="more" class="muted">nothing — anyone may reach it</span><span v-else class="muted">nothing<span class="dt-ph-words"> in front</span></span></template>
            <state-pill v-else-if="(column.key === 'state')" :tone="row.state.tone" :text="row.state.text" :title="row.state.hint"/>
        </template>
        <template #actions="{row, ask}">
            <button v-if="row.off" type="button" :disabled="busy" @click="turn(row, true)">Answer again</button>
            <button v-else type="button" title="Not answered for now, and kept for later" :disabled="busy" @click="turn(row, false)">Set aside</button>
            <button type="button" class="danger" :disabled="busy" @click="ask('Forget ' + row.host + '? The door of ' + row.title + ' answers it no more.', 'Forget it', () => drop(row))">Forget it…</button>
        </template>
        <template #page="{row}">
            <door-form :key="rule_key(row)" :rule="row" :state="state" @cancel="leave" @saved="saved"/>
        </template>
    </data-table>
    <under-page :at="['new']" name="New door name">
        <door-form :state="state" @cancel="leave" @saved="made"/>
    </under-page>
    <!-- Whether each machine has a door at all, and whether it holds the latest table -->
    <data-table framed title="Each machine's door" :columns="door_columns" :rows="machines" row_key="name" :on_row="(v => $emit('remote', v.name))" empty="No machines yet. A door is a machine's own — add a remote first.">
        <template #head_acts><a href="/docs/doors#open-a-machines-door">How to open one</a></template>
        <template #cell="{row, column}">
            <span v-if="(column.key === 'name')" class="dt-state"><span class="dot" :class="((row.phase === 'online') ? 'running' : '')"/><span class="name">{{ row.title || row.name }}</span></span>
            <span v-else-if="(column.key === 'door')" :class="{muted: (door_open(row) === false)}">{{ door_said(row) }}</span>
            <span v-else-if="(column.key === 'routes')" :class="door_routes_said(row).tone" :title="door_routes_said(row).hint">{{ door_routes_said(row).text }}</span>
            <span v-else-if="(column.key === 'streams')" class="muted">{{ streams_text(row) }}</span>
            <code v-else-if="(column.key === 'path')" class="muted">{{ door_path(row) }}</code>
        </template>
    </data-table>
</article>
`,
    components: {'data-table': data_table, 'door-form': door_form, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'under-page': under_page},
    props: ['state'],
    emits: ['remote', 'saved'],
    data: function () {
        // filter, show: the find box and the chip picked, all, ok or need
        return {DOOR_ICON, note: '', bad: false, busy: false, filter: '', show: 'all'};
    },
    computed: {
        // The tables' columns, each that may fold with when
        rule_columns: function () {
            return [
                {key: 'host', label: 'Name', wraps: true},
                {key: 'machine', label: 'Remote', fold: 3},
                {key: 'service', label: 'Answered by', fold: 4},
                {key: 'behind', label: 'In front', fold: 2},
                {key: 'state', label: 'Status', phone: 'state'},
            ];
        },
        door_columns: function () {
            return [
                {key: 'name', label: 'Remote', wraps: true},
                {key: 'door', label: 'Door', fold: 3},
                {key: 'routes', label: 'Routes'},
                {key: 'streams', label: 'Riding now', fold: 2, hide: v => (v.streams === 0)},
                {key: 'path', label: 'Where it is', fold: 1, hide: v => (this.door_path(v) === '')},
            ];
        },
        machines: function () {
            return (this.state === null) ? [] : this.state.remotes;
        },
        services: function () {
            return (this.state === null) ? [] : this.state.services;
        },
        // Every rule in the fleet as one list, because that is the question this page answers:
        // which name, on which machine's front, is taken by what
        rules: function () {
            const names = this.services.map(v => v.name);
            const written = [];
            for (const item of this.machines) {
                const inbound = (item.inbound === undefined) ? {} : item.inbound;
                for (const host of Object.keys(inbound)) {
                    // The wall its service stands behind at every address is the one asked
                    const own = this.state.services.find(v => v.name === inbound[host].service);
                    const auth = ((own !== undefined) && (own.auth !== null)) ? own.auth : ((inbound[host].auth === undefined) ? null : inbound[host].auth);
                    const rule = {machine: item.name, title: item.title || item.name, host, service: inbound[host].service, off: (inbound[host].off === true), auth, said: (inbound[host].auth === undefined) ? null : inbound[host].auth};
                    written.push(Object.assign(rule, {state: door_rule_state(rule, item, names)}));
                }
            }
            // What needs you first, then the rest as they were written
            const rank = {bad: 0, busy: 1, idle: 2, run: 3};
            return written.map((v, i) => ({v, i})).sort((a, b) => ((rank[a.v.state.tone] - rank[b.v.state.tone]) || (a.i - b.i))).map(v => v.v);
        },
        // The rows the find box and the chip leave
        rules_shown: function () {
            const word = this.filter.toLowerCase();
            return this.rules.filter(v => ((this.show === 'all') || (this.need(v) === (this.show === 'need'))) && ((word === '') || `${v.host} ${v.title} ${v.service}`.toLowerCase().includes(word)));
        },
        chips: function () {
            const need = this.rules.filter(v => this.need(v)).length;
            return [{value: 'all', label: 'All', phase: null, count: this.rules.length}, {value: 'ok', label: 'Answer', phase: 'running', count: this.rules.length - need}, {value: 'need', label: 'Needs you', phase: 'failed', count: need}];
        },
        foot: function () {
            const need = this.rules.filter(v => this.need(v)).length;
            const out = [{text: `${this.rules.length} ${(this.rules.length === 1) ? 'name' : 'names'}`, tone: ''}];
            if (need > 0) {
                out.push({text: `${need} ${(need === 1) ? 'needs' : 'need'} you`, tone: 'bad'});
            }
            return out;
        },
    },
    methods: {
        door_routes_said,
        door_said,
        click_new_door_name: function () {
            page_under.open(['new'], 'New door name');
        },
        leave: function () {
            page_under.leave();
        },
        made: function () {
            page_under.leave();
            this.$emit('saved');
        },
        // One changed on its own page, which goes on at the address its name has now
        saved: function (rule) {
            page_under.rename(this.rule_key(rule));
            this.$emit('saved');
        },
        rule_key: function (rule) {
            return `${rule.host}@${rule.machine}`;
        },
        // A name that does not answer, or not yet, needs you
        need: function (rule) {
            return (rule.state.tone === 'bad') || (rule.state.tone === 'busy');
        },
        rule_class: function (rule) {
            if (rule.off) {
                return 'off';
            }
            return {bad: 'dt-bad', busy: 'dt-warn'}[rule.state.tone] || '';
        },
        streams_text: function (item) {
            if (item.streams === 0) {
                return '';
            }
            return (item.streams === 1) ? '1 stream' : `${item.streams} streams`;
        },
        door_open: function (item) {
            const door = door_of(item);
            return (door !== null) && (door.mode !== '0600');
        },
        door_path: function (item) {
            const door = door_of(item);
            return (door === null) ? '' : door.path;
        },
        // Set aside for now, and put back later. The name stays where it is — retyping one is
        // how a name comes back subtly different.
        turn: async function (rule, on) {
            await this.rules_write(rule.machine, function (inbound) {
                inbound[rule.host] = door_rule_value(rule.service, on === false, rule.said);
            });
        },
        drop: async function (rule) {
            await this.rules_write(rule.machine, function (inbound) {
                delete inbound[rule.host];
            });
        },
        rules_write: async function (name, change) {
            this.busy = true;
            this.report('', false);
            const problem = await door_rules_write(name, change);
            this.busy = false;
            if (problem !== null) {
                this.report(problem, true);
            }
            this.$emit('saved');
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
    },
};

export default networking_pane;
