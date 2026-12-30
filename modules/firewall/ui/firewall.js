import clock_of from '../../clock_of.js';
import command_copy from '../../command_copy.js';
import data_table from '../../data_table.js';
import firewall_actions from './firewall_actions.js';
import firewall_ports from './firewall_ports.js';
import firewall_rule_form from './firewall_rule_form.js';
import firewall_undo from './firewall_undo.js';
import items_view from '../../items_view.js';
import page_under from '../../page_under.js';
import under_page from '../../under_page.js';
import under_trouble from '../../under_trouble.js';

// The firewall of one machine, ufw, with the ports it listens on: first the ports, each with
// how far its address reaches and what the firewall does to it, Allow or Close from its row;
// then the rules as ufw keeps them, New rule in their head and Delete in a row, with Undo. A
// click on a port or on a rule goes to its own page, and so does New rule, step by step. A change
// from a row shows at once, marked while the machine makes it. The host page gives the API, the
// colours and its usual classes: card, list-card, list-acts, st-pill, pill, muted, bad, primary,
// link; its rules are the page's items-view, drawn as the manifest's columns say, and its ports
// the page's data-table, both imported from the page beside it, as the frame of its form is and
// the button that copies the command the ports were read with.

// The columns of the ports' list, the first to fold the lowest; the actions fold before them
// all. A row is a port joined with what the firewall does to it (firewall_ports), not a socket
// as the module lists them, so its columns are the page's own.
const PORT_COLUMNS = [
    {key: 'port', label: 'Port'},
    {key: 'reach', label: 'Reachable from · address', fold: 2},
    {key: 'firewall', label: 'Firewall', wraps: true, wide: false},
    {key: 'held', label: 'Held by', fold: 1, hide: v => (v.held === '')},
];

// Which ports the list shows: all of them, those others can reach, or those only this machine can
const SHOWS = [
    {value: 'all', label: 'All'},
    {value: 'beyond', label: 'Reachable from outside'},
    {value: 'local', label: 'This machine only'},
];

// Why Close is not offered on a port a container publishes
const DOCKER_SAID = 'Docker publishes it on this address, and its rules come before ufw\'s: publish it on 127.0.0.1 or the tailnet address instead, in its docker run or compose file';

const firewall = {
    template: `
<article class="fw">
    <under-trouble :text="trouble"/>
    <div v-if="(state === null)" class="card fw-card">
        <b v-if="bad">The firewall was not read.</b>
        <p :class="(bad ? 'bad' : 'muted')"><span v-if="busy" class="spin"/>{{ (note === '' ? 'Asking the machine for its firewall…' : note) }}</p>
        <div v-if="bad"><button type="button" :disabled="(busy || offline)" @click="read">Refresh</button></div>
    </div>
    <div v-else-if="(state.installed === false)" class="card fw-card">
        <b>ufw is not on this machine.</b>
        <p class="muted">Install it in its Shell, then read again: <code>sudo apt-get install ufw</code></p>
        <div><button type="button" :disabled="offline" @click="read">Refresh</button></div>
    </div>
    <template v-else>
        <!-- How it stands, in one band: on or off, its defaults, what goes on; Turn off and
             Refresh -->
        <div class="card fw-state">
            <span class="st-pill" :class="(state.active ? 'run' : 'idle')"><i aria-hidden="true"/>{{ (state.active ? 'on' : 'off') }}</span>
            <span class="fw-cut" :title="defaults_text">{{ defaults_text }}</span>
            <span v-if="(note !== '')" class="fw-cut" :class="(bad ? 'bad' : 'muted')" :title="note"><span v-if="busy" class="spin"/>{{ note }}</span>
            <div class="list-acts">
                <button type="button" :class="{primary: (state.active === false)}" :disabled="(busy || offline)" @click="switch_to(state.active ? 'disable' : 'enable')">{{ (state.active ? 'Turn off' : 'Turn on') }}</button>
                <button type="button" class="icon-button" title="Refresh" aria-label="Refresh" :disabled="(busy || offline)" @click="read"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg></button>
            </div>
        </div>
        <!-- Turning it on with nothing to let ssh in closes ssh; the host says what still reaches it -->
        <div v-if="(state.ssh_open === false && state.active === false)" class="card fw-warn">
            <span><b>No rule lets ssh (22) in.</b> Turned on like this, the firewall closes ssh to this machine.<template v-if="(stays !== '')">{{ (' ' + stays) }}</template></span>
            <button type="button" :disabled="(busy || offline)" @click="ssh_allow">Allow 22/tcp</button>
        </div>
        <firewall-undo v-if="(undo !== null)" :rule="undo" :busy="(busy || offline)" @undo="undo_run" @close="undo = null"/>
        <!-- How many ports reach how far, then each port in a card: a filter, the chips, the
             table, and where the machine is at its foot -->
        <template v-if="(ports !== null)">
            <div class="fw-tiles">
                <div class="card fw-tile" :class="{hot: (counts.open > 0)}">
                    <span class="muted">Open to the internet</span>
                    <b>{{ counts.open }}</b>
                    <small class="muted">a public address, and nothing keeps it out</small>
                </div>
                <div class="card fw-tile" :class="{warm: (counts.network > 0)}">
                    <span class="muted">Open on a network</span>
                    <b>{{ counts.network }}</b>
                    <small class="muted">a private network or the tailnet</small>
                </div>
                <div class="card fw-tile">
                    <span class="muted">Kept out by the firewall</span>
                    <b>{{ counts.closed }}</b>
                    <small class="muted">it listens, and nobody outside gets to it</small>
                </div>
                <div class="card fw-tile">
                    <span class="muted">This machine only</span>
                    <b>{{ counts.local }}</b>
                    <small class="muted">loopback: nothing outside can knock</small>
                </div>
            </div>
        </template>
        <div class="card list-card fw-ports-card">
            <div class="card-head"><h2>Listening ports <span :class="(ports_bad ? 'bad' : 'muted')"><span v-if="ports_reading" class="spin"/>{{ ports_note }}</span></h2></div>
            <template v-if="(ports !== null)">
                <div class="list-tools">
                    <input v-model="query" type="search" class="find-box" placeholder="Find a port" title="by its number or by the program that holds it" spellcheck="false" aria-label="Find a port by its number or by the program that holds it">
                    <span class="dt-chips">
                        <button v-for="option of SHOWS" :key="option.value" type="button" class="chip" :class="{on: (show === option.value)}" @click="show = option.value">{{ option.label }} <span class="muted">{{ show_count(option.value) }}</span></button>
                    </span>
                    <span class="list-right"><command-copy :commands="ports.commands"/></span>
                </div>
                <data-table class="fw-ports dt-banded" :columns="PORT_COLUMNS" :rows="shown" :rows_all="port_rows" :row_key="port_step" :under="['ports']" :name_of="port_name" :says_of="(row => ({text: ((row.held || 'what holds it is not known') + ' · ' + row.reach.text), tone: ''}))" :note="note" :note_bad="bad" :row_class="port_class" :empty="(port_rows.length === 0 ? 'This machine listens on no port.' : 'No port matches.')" actions_label="Change">
                    <template #cell="{row, column}">
                        <template v-if="(column.key === 'port')"><span class="fw-port">{{ (row.port === 0 ? '*' : row.port) }}</span><span class="muted">/{{ row.proto }}</span></template>
                        <template v-else-if="(column.key === 'reach')"><span class="pill" :class="row.reach.tone">{{ row.reach.text }}</span> <code class="muted">{{ row.addresses.join(' ') }}</code></template>
                        <span v-else-if="(column.key === 'firewall')" :class="verdict_class(row)" :title="(row.verdict.rule === null ? '' : ('ufw ' + row.verdict.rule.command))">{{ row.verdict.text }}</span>
                        <span v-else class="muted">{{ row.held }}</span>
                    </template>
                    <template #actions="{row}">
                        <span v-if="(pending[row.key] !== undefined)" class="muted"><span class="spin"/>{{ pending[row.key] }}</span>
                        <button v-else-if="(row.verdict.kind === 'closed')" type="button" :disabled="(busy || offline)" :title="('ufw allow ' + row.port + '/' + row.proto)" @click="port_allow(row)">Allow</button>
                        <button v-else-if="(row.verdict.kind === 'open' && closable(row))" type="button" :disabled="(busy || offline)" :title="('Delete ufw ' + row.verdict.rule.command)" @click="port_close(row)">Close</button>
                        <span v-else-if="row.verdict.docker" class="muted" :title="DOCKER_SAID">published by Docker</span>
                        <span v-else-if="(row.verdict.kind === 'open')" class="muted" title="Let in by the default policy or by a wider rule: change the rules below">by a rule below</span>
                    </template>
                    <template #details="{row}">
                        <div v-if="(row.verdict.rule !== null)">
                            <dt>The rule for it</dt>
                            <dd><button type="button" class="link" @click="rule_open(row.verdict.rule)"><code>ufw {{ rule_name(row.verdict.rule) }}</code></button></dd>
                        </div>
                        <div v-if="row.verdict.docker" class="wide">
                            <dt>How to close it</dt>
                            <dd>{{ DOCKER_SAID }}.</dd>
                        </div>
                    </template>
                    <template #page><firewall-undo v-if="(undo !== null)" :rule="undo" :busy="(busy || offline)" @undo="undo_run" @close="undo = null"/></template>
                </data-table>
                <div v-if="(addresses !== null && addresses.length > 0)" class="dt-foot list-foot fw-at">This machine is at <code v-for="address of addresses" :key="address">{{ address }}</code></div>
            </template>
        </div>
        <items-view title="Rules" :items="rules" module="firewall" kind="rules" :under="['rules']" :name_of="rule_name" :says_of="rule_says" :step="rule_step" :said="note" :said_bad="bad" :empty="('No rules. ' + (state.active ? 'Only what the defaults allow gets through.' : 'Add one, then turn the firewall on.'))" actions_label="Change">
            <template #head_acts><button type="button" class="link dt-head-act" :disabled="offline" @click="click_new_rule"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New rule</button></template>
            <template #cell-action="{item, more}">
                <code v-if="more">ufw {{ rule_name(item) }}</code>
                <template v-else><span class="fw-action" :class="('fw-' + item.action)" :title="('ufw ' + item.command)">{{ item.action }}</span> <span v-if="(item.direction === 'out')" class="muted">out</span></template>
            </template>
            <template #details="{item}"><div><dt>Action</dt><dd><span class="fw-action" :class="('fw-' + item.action)">{{ item.action }}</span> {{ ((item.direction === 'out') ? 'what goes out' : 'what comes in') }}</dd></div></template>
            <template #cell-port="{item}">{{ port_text(item) }}</template>
            <template #cell-from="{item}">{{ from_text(item) }}</template>
            <template #cell-to="{item}"><span class="muted">{{ to_text(item) }}</span></template>
            <template #actions="{item: row}">
                <button type="button" class="danger" :aria-label="('Delete ' + row.command)" :title="('Delete ufw ' + row.command)" :disabled="(busy || offline)" @click="remove(row)">Delete</button>
            </template>
        </items-view>
        <under-page :at="['rules', 'new']" name="New rule">
            <firewall-rule-form :base="base" :active="state.active" :ports="port_rows" :stays="stays" @added="added" @cancel="leave"/>
        </under-page>
    </template>
</article>
`,
    components: {'command-copy': command_copy, 'data-table': data_table, 'firewall-rule-form': firewall_rule_form, 'firewall-undo': firewall_undo, 'items-view': items_view, 'under-page': under_page, 'under-trouble': under_trouble},
    props: {
        base: {type: String, required: true},
        offline: {type: Boolean, default: false},
        // The machine's own addresses, for how far a port on every address reaches; null
        // when they are not known
        addresses: {type: Array, default: null},
        // What still reaches the machine once the firewall closes ssh, said after the warning
        stays: {type: String, default: ''},
    },
    data: function () {
        return {
            PORT_COLUMNS,
            SHOWS,
            DOCKER_SAID,
            state: null,
            ports: null,
            ports_note: '',
            ports_bad: false,
            ports_reading: false,
            query: '',
            show: 'all',
            // A port's row while its rule is being written: key → what is being done
            pending: {},
            // Rules gone from the list before the machine has let them go
            deleting: [],
            undo: null,
            busy: false,
            note: '',
            bad: false,
        };
    },
    computed: {
        port_rows: function () {
            return (this.ports === null) ? [] : firewall_ports(this.ports.items, this.addresses, this.state);
        },
        // What actually gets through: a port the firewall keeps out counts as kept out, however
        // open its address
        counts: function () {
            const out = {open: 0, network: 0, closed: 0, local: 0};
            for (const row of this.port_rows) {
                if (row.reach.exposure === 'local') {
                    out.local++;
                }
                else if ((row.verdict.kind === 'closed') && row.verdict.now) {
                    out.closed++;
                }
                else {
                    out[row.reach.exposure]++;
                }
            }
            return out;
        },
        shown: function () {
            const query = this.query.trim().toLowerCase();
            return this.port_rows.filter(function (row) {
                return this.show_has(this.show, row) && ((query === '') || (String(row.port) === query) || row.held.toLowerCase().includes(query));
            }, this);
        },
        // The ports two programs hold, each on an address of its own: their pages say which one
        ports_shared: function () {
            const names = this.port_rows.map(this.port_name);
            return new Set(names.filter((v, i) => (names.indexOf(v) !== i)));
        },
        // Why neither a port's page nor a rule's can be shown
        trouble: function () {
            if (this.state === null) {
                return this.bad ? `The firewall was not read: ${this.note}` : '';
            }
            if (this.state.installed === false) {
                return 'ufw is not on this machine.';
            }
            return ((page_under.at[0] === 'ports') && (this.ports === null) && this.ports_bad) ? `The ports were not read: ${this.ports_note}` : '';
        },
        rules: function () {
            return (this.state === null) ? [] : this.state.rules.filter(v => this.deleting.includes(v.command) === false);
        },
        defaults_text: function () {
            if ((this.state === null) || (this.state.defaults === null)) {
                return ((this.state !== null) && (this.state.active === false)) ? 'Rules are kept, and apply once it is on' : '';
            }
            const d = this.state.defaults;
            return `In: ${d.incoming || '?'} by default · out: ${d.outgoing || '?'}`;
        },
    },
    watch: {
        offline: function (value) {
            if (value === false) {
                this.read();
            }
        },
    },
    methods: {
        // Whether a port is among those a chip shows: all, reachable from outside, this machine
        show_has: function (show, row) {
            if (show === 'beyond') {
                return (row.reach.exposure !== 'local');
            }
            if (show === 'local') {
                return (row.reach.exposure === 'local');
            }
            return true;
        },
        show_count: function (show) {
            return this.port_rows.filter(v => this.show_has(show, v)).length;
        },
        read: async function () {
            await Promise.all([this.ask('GET', '', null, ''), this.ports_read()]);
        },
        ports_read: async function () {
            this.ports_note = 'reading…';
            this.ports_bad = false;
            this.ports_reading = true;
            try {
                const answer = await fetch(`${this.base}/ports`, {cache: 'no-store'});
                const ports = await answer.json();
                if (answer.ok === false) {
                    this.ports_note = ports.error;
                    this.ports_bad = true;
                    return;
                }
                this.ports = ports;
                this.ports_note = `${ports.items.length} ${(ports.items.length === 1) ? 'socket' : 'sockets'} · read ${clock_of(Date.now(), Date.now(), {seconds: true})}`;
            }
            catch (error) {
                this.ports_note = error.message;
                this.ports_bad = true;
            }
            finally {
                this.ports_reading = false;
            }
        },
        // 22/tcp, as ufw writes it
        port_name: function (row) {
            return `${row.port}/${row.proto}`;
        },
        // 22-tcp in the address; 53-udp-dnsmasq-812 where another program holds 53/udp too
        port_step: function (row) {
            return words_joined(this.ports_shared.has(this.port_name(row)) ? `${this.port_name(row)} ${row.held}` : this.port_name(row));
        },
        // A rule as it is written, its comment aside
        rule_name: function (rule) {
            return rule.command.replace(/ comment '.*'$/, '');
        },
        rule_step: function (rule) {
            return words_joined(this.rule_name(rule));
        },
        // The line under its name on its page: what it does, and for which way
        rule_says: function (rule) {
            const action = firewall_actions.find(v => v.value === rule.action);
            return {text: `${(rule.direction === 'out') ? 'What goes out' : 'What comes in'}: ${(action === undefined) ? rule.action : action.says}.`, tone: ''};
        },
        rule_open: function (rule) {
            page_under.open(['rules', this.rule_step(rule)], this.rule_name(rule));
        },
        // A rule for this port alone, from anywhere
        port_allow: async function (row) {
            this.pending[row.key] = 'allowing…';
            await this.ask('POST', '/rules', {action: 'allow', direction: 'in', port: String(row.port), proto: row.proto}, `Allowed ${row.port}/${row.proto}`);
            delete this.pending[row.key];
        },
        // The rule that lets it in goes, with Undo
        port_close: async function (row) {
            this.pending[row.key] = 'closing…';
            await this.remove(row.verdict.rule);
            delete this.pending[row.key];
        },
        // Close only takes away a rule that is about this one port: a range or a list of ports,
        // a service by name or the default stays to be changed in the rules below
        closable: function (row) {
            const rule = row.verdict.rule;
            return (rule !== null) && (rule.from === 'any') && (rule.app === null) && (rule.port === String(row.port));
        },
        // A port's row tinted by how far it reaches, and marked when the firewall shuts it now
        port_class: function (row) {
            return [`fw-${row.reach.exposure}`].concat(((row.verdict.kind === 'closed') && row.verdict.now) ? ['fw-shut'] : []);
        },
        verdict_class: function (row) {
            if ((row.verdict.kind === 'open') && (row.reach.exposure === 'open')) {
                return 'bad';
            }
            return ((row.verdict.kind === 'closed') && row.verdict.now) ? 'fw-ok' : 'muted';
        },
        click_new_rule: function () {
            page_under.open(['rules', 'new'], 'New rule');
        },
        leave: function () {
            page_under.leave();
        },
        // The form's answer is the firewall as it is now: its rule is the last row
        added: function (state, name) {
            this.state = state;
            this.note = `Added ${name}`;
            this.bad = false;
            page_under.leave();
        },
        ssh_allow: async function () {
            await this.ask('POST', '/rules', {action: 'allow', direction: 'in', port: '22', proto: 'tcp'}, 'Added 22/tcp');
        },
        // The row goes at once, and its page back to the list; Undo puts the same rule back
        remove: async function (rule) {
            if (page_under.holds(['rules', this.rule_step(rule)])) {
                page_under.leave();
            }
            this.deleting.push(rule.command);
            const answer = await this.ask('POST', '/rules/delete', {command: rule.command}, '');
            this.deleting = this.deleting.filter(v => v !== rule.command);
            if ((answer !== null) && (answer.undo !== undefined)) {
                this.undo = answer.undo;
            }
        },
        // Back at its old place in the list: the first rule that matches is the one ufw goes by
        undo_run: async function () {
            const undo = this.undo;
            this.undo = null;
            await this.ask('POST', '/rules', undo, 'Put back');
        },
        switch_to: async function (action) {
            await this.ask('POST', `/${action}`, null, (action === 'enable') ? 'Turned on' : 'Turned off');
        },
        // One call to the module: its answer is the firewall as it is now
        ask: async function (method, tail, body, said) {
            this.busy = true;
            this.note = (method === 'GET') ? '' : 'Writing on the machine…';
            this.bad = false;
            try {
                const answer = await fetch(`${this.base}${tail}`, {method, cache: 'no-store', body: (body === null) ? undefined : JSON.stringify(body)});
                const firewall = await answer.json();
                if (answer.ok === false) {
                    this.note = firewall.error;
                    this.bad = true;
                    return null;
                }
                this.state = firewall;
                this.note = said;
                return firewall;
            }
            catch (error) {
                this.note = error.message;
                this.bad = true;
                return null;
            }
            finally {
                this.busy = false;
            }
        },
        port_text: function (rule) {
            if (rule.app !== null) {
                return rule.app;
            }
            if (rule.port === null) {
                return 'every port';
            }
            return (rule.proto === null) ? rule.port : `${rule.port}/${rule.proto}`;
        },
        from_text: function (rule) {
            return (rule.from === 'any') ? 'anywhere' : rule.from;
        },
        to_text: function (rule) {
            const to = (rule.to === 'any') ? 'this machine' : rule.to;
            return (rule.on === null) ? to : `${to} on ${rule.on}`;
        },
    },
    mounted: function () {
        if (this.offline === false) {
            this.read();
        }
    },
};

// Words for an address: allow-from-10.0.0.0-8 of "allow from 10.0.0.0/8"
function words_joined(text)
{
    return text.split(/[^A-Za-z0-9.:_]+/).filter(v => (v !== '')).join('-');
}

export default firewall;
