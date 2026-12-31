import CATEGORIES from './categories.js';
import data_table from './data_table.js';
import door_form from './door_form.js';
import door_rule_state from './door_rule_state.js';
import door_rule_value from './door_rule_value.js';
import door_rule_written from './door_rule_written.js';
import door_rules_write from './door_rules_write.js';
import name_cell from './name_cell.js';
import page_under from './page_under.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

const COLUMNS = [
    {key: 'host', label: 'Address'},
    {key: 'title', label: 'At the door of', fold: 1},
    {key: 'auth', label: 'In front', fold: 2},
    {key: 'state', label: 'Status', phone: 'state'},
];

// The icon of an address
const ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>';

// A service's public addresses, where the service is rather than among every machine's: the names
// machines' doors answer for it, a row each, with the door, the wall in front and how it stands;
// with none, a card of one line among those of its Settings. A click on a row goes to the name's
// own page, on Doors, where it is changed; + address is a page under the service's Settings,
// /services/<name>/settings/addresses/new.
//
// Emits: door(key), a name's own page asked for, by its key on Doors
const service_doors = {
    template: `
<div class="svc-doors" :class="{wide: (rows.length > 0)}">
    <p v-if="(note !== '')" class="bad">{{ note }}</p>
    <section v-if="(rows.length === 0)" class="card svc-set-card">
        <div class="svc-set-head">
            <b title="The names that a machine's door answers for it, open to anyone or behind a wall">${ICON}Public addresses</b>
            <span class="svc-set-acts"><button type="button" class="add" @click="click_new_address"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>address</button></span>
        </div>
    </section>
    <data-table v-else :columns="COLUMNS" :rows="rows" :total="rows.length" :row_key="row_key" :row_class="row_class" :on_row="(row => $emit('door', door_key(row)))" framed title="Public addresses" :foot="foot">
        <template #head_acts><button type="button" class="link dt-head-act" @click="click_new_address"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New address</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'host')" :icon="DOOR_ICON" :name="row.host" :line="line_of(row)" :tone="({bad: 'bad', busy: 'warn'}[row.state.tone] || '')" mono/>
            <template v-else-if="(column.key === 'title')">{{ row.title }}</template>
            <template v-else-if="(column.key === 'auth')"><state-pill v-if="(row.auth !== null)" tone="acc" :text="row.auth"/><span v-else class="muted">nothing<span class="dt-ph-words"> in front</span></span></template>
            <state-pill v-else :tone="row.state.tone" :text="row.state.text" :title="row.state.hint"/>
        </template>
        <template #actions="{row, ask}">
            <a v-if="(row.url !== null)" role="menuitem" :href="row.url" target="_blank" rel="noopener">Visit it ↗</a>
            <template v-if="(row.pattern === null)">
                <button v-if="row.off" type="button" :disabled="busy" @click="turn(row, true)">Answer again</button>
                <button v-else type="button" title="Not answered for now, and kept for later" :disabled="busy" @click="turn(row, false)">Set aside</button>
                <button type="button" class="danger" :disabled="busy" @click="ask('Forget ' + row.host + '? The door of ' + row.title + ' answers it no more.', 'Forget it', () => drop(row))">Forget it…</button>
            </template>
        </template>
    </data-table>
    <under-page :at="['addresses', 'new']" name="New address">
        <door-form title="New address" create_label="Add the address" :state="state" :to="view.name" @cancel="leave" @saved="leave"/>
    </under-page>
</div>
`,
    components: {'data-table': data_table, 'door-form': door_form, 'name-cell': name_cell, 'state-pill': state_pill, 'under-page': under_page},
    props: {
        // The service, and the status it is in, for the machines and the walls there are
        view: {type: Object, required: true},
        state: {type: Object, required: true},
    },
    emits: ['door'],
    data: function () {
        return {busy: false, note: '', COLUMNS, DOOR_ICON: CATEGORIES.find(v => v.key === 'doors').icon};
    },
    computed: {
        // Every name on every machine that this service answers: its own rules, and its addresses
        // under a rule of "*", which is every app's under its pattern and changed on Doors
        rows: function () {
            const names = this.state.services.map(v => v.name);
            const own = this.view.publish.hosts.map(v => v.split('/')[0]);
            const out = [];
            for (const remote of this.state.remotes) {
                const inbound = remote.inbound || {};
                for (const [written, value] of Object.entries(inbound)) {
                    const rule = (typeof value === 'string') ? {service: value} : value;
                    const hosts = (rule.service === '*') ? own.filter(v => (door_rule_written(inbound, v) === written)) : ((rule.service === this.view.name) ? [written] : []);
                    for (const host of hosts) {
                        out.push({
                            host,
                            machine: remote.name,
                            title: remote.title || remote.name,
                            pattern: (rule.service === '*') ? written : null,
                            off: (rule.off === true),
                            auth: this.view.auth || rule.auth || null,
                            said: rule.auth || null,
                            url: (host.startsWith('*') || (rule.off === true)) ? null : `https://${host}`,
                            state: door_rule_state(rule, remote, names),
                        });
                    }
                }
            }
            return out;
        },
        // How many, and how many of them do not answer
        foot: function () {
            if (this.rows.length === 0) {
                return null;
            }
            const out = [{text: `${this.rows.length} ${(this.rows.length === 1) ? 'address' : 'addresses'}`, tone: ''}];
            const need = this.rows.filter(v => ['bad', 'busy'].includes(v.state.tone)).length;
            if (need > 0) {
                out.push({text: `${need} ${(need === 1) ? 'needs' : 'need'} you`, tone: 'bad'});
            }
            return out;
        },
    },
    methods: {
        row_key: function (row) {
            return `${row.host}@${row.machine}`;
        },
        // The key on Doors of the rule that gives the name
        door_key: function (row) {
            return `${(row.pattern === null) ? row.host : row.pattern}@${row.machine}`;
        },
        row_class: function (row) {
            if (row.off) {
                return 'off';
            }
            return {bad: 'dt-bad', busy: 'dt-warn'}[row.state.tone] || '';
        },
        line_of: function (row) {
            if (['bad', 'busy'].includes(row.state.tone)) {
                return row.state.hint;
            }
            return (row.pattern === null) ? '' : `by the one rule for every app under ${row.pattern}`;
        },
        click_new_address: function () {
            page_under.open(['addresses', 'new'], 'New address');
        },
        leave: function () {
            page_under.leave();
        },
        // Set aside and put back. The name stays written — retyping one is how a name comes back
        // subtly different.
        turn: async function (row, on) {
            const service = this.view.name;
            await this.write(row.machine, function (inbound) {
                inbound[row.host] = door_rule_value(service, on === false, row.said);
            });
        },
        drop: async function (row) {
            await this.write(row.machine, function (inbound) {
                delete inbound[row.host];
            });
        },
        write: async function (machine, change) {
            this.busy = true;
            this.note = '';
            const problem = await door_rules_write(machine, change);
            this.busy = false;
            this.note = problem || '';
        },
    },
};

export default service_doors;
