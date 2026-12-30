import door_name_taken from './door_name_taken.js';
import door_rule_value from './door_rule_value.js';
import door_rules_write from './door_rules_write.js';
import door_said from './door_said.js';
import machine_tile from './machine_tile.js';
import machine_tiles from './machine_tiles.js';
import step_frame from './step_frame.js';

// The wall a service's new address is put behind unless another is picked: one called this
const WALL_NAME = 'authwall';

// A name a machine's door answers, the service that takes it and the wall in front: a new one's,
// step by step, or one there is, changed on its own page.
//
//     rule    the rule changed, {machine, host, service, off, said}; null for a new one
//     to      the service a new one is for, asked on that service's page; '' to ask which
//     state   the status: the machines and the services there are
//
// A page that calls a new one something else gives its title and its create_label, which go on
// to the step frame in place of the ones here.
//
// Emits: saved({machine, host}), once it is written; cancel
const door_form = {
    template: `
<step-frame :says="line" :steps="steps" :step="step" :mode="mode_now" :switchable="(rule === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" busy_label="Saving…" :create_label="((rule === null) ? 'Add the name' : 'Save')" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('cancel')" @create="save">
    <template #name>
        <div class="sf-field">
            <label for="door-host">Name</label>
            <input id="door-host" ref="host" v-model.trim="host" class="sf-mono" :class="{wrong: (taken !== '')}" inputmode="url" placeholder="echo.example.com" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="door-host-says" @keydown.enter.prevent="keydown_enter">
            <p v-if="(taken !== '')" id="door-host-says" class="sf-hint bad">{{ taken }}</p>
            <p v-else id="door-host-says" class="sf-hint"><code>*.example.com</code> stands for every name under it</p>
        </div>
        <div class="sf-field">
            <span class="sf-label">Answered at the door of</span>
            <div v-if="(tiles.length > 0)" class="machine-cards" role="radiogroup" aria-label="The machine whose door answers the name">
                <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === machine)" @click="machine = item.value"/>
            </div>
            <p v-else class="sf-hint warn">No machine yet. A door is on one of them: add a remote first.</p>
        </div>
    </template>
    <template #service>
        <div v-if="(to === '')" class="sf-field">
            <label for="door-service">Service</label>
            <select id="door-service" v-model="service">
                <option value="">a service…</option>
                <option value="*">the app whose address it is: *</option>
                <option v-for="item of state.services" :key="item.name" :value="item.name">{{ item.title || item.name }}</option>
            </select>
            <p class="sf-hint">it keeps its own address as well: this is one more name it answers to</p>
        </div>
        <div class="sf-field">
            <label for="door-auth">In front of it</label>
            <select v-if="(service_wall === null)" id="door-auth" v-model="auth">
                <option value="">nothing: anyone may reach it</option>
                <option v-for="item of fronts" :key="item.name" :value="item.name">{{ item.title || item.name }}</option>
            </select>
            <select v-else id="door-auth" disabled><option>{{ service_wall }}</option></select>
            <p v-if="(service_wall === null)" class="sf-hint">an authwall, asked before anything else is touched: its no sends the visitor to sign in</p>
            <p v-else class="sf-hint">{{ service }} stands behind it at every address of its own, and here</p>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/></svg><span class="mono">{{ host || 'no name yet' }}</span></p>
        <p class="sum-line"><span>{{ (machine === '') ? 'at no door yet' : ('at the door of ' + machine) }}, {{ (service === '') ? 'answered by nothing yet' : ((service === '*') ? 'answered by the app whose address it is' : ('answered by ' + service)) }}</span></p>
        <p class="sum-line"><span>{{ (front === '') ? 'nothing in front: anyone may reach it' : ('behind ' + front) }}</span></p>
    </template>
    <template #note>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        rule: {type: Object, default: null},
        to: {type: String, default: ''},
        state: {type: Object, required: true},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        const wall = ((this.to !== '') && (this.to !== WALL_NAME) && this.state.services.some(v => v.name === WALL_NAME)) ? WALL_NAME : null;
        const only = (this.state.remotes.length === 1) ? this.state.remotes[0].name : '';
        const rule = (this.rule === null) ? {machine: only, host: '', service: this.to, said: wall} : this.rule;
        // `editing` is where the rule changed is written now, null for a new one
        return {host: rule.host, machine: rule.machine, service: rule.service, auth: rule.said || '', editing: (this.rule === null) ? null : {machine: rule.machine, host: rule.host}, step: 0, mode: 'steps', note: '', bad: false, busy: false};
    },
    computed: {
        // The line under the page's name; none on a name's own page
        line: function () {
            if (this.rule !== null) {
                return '';
            }
            return (this.to === '') ? 'A public name, the machine that answers it and the service it reaches.' : `A public name ${this.to} answers at, beside its own address on serviceman.`;
        },
        mode_now: function () {
            return (this.rule === null) ? this.mode : 'page';
        },
        steps: function () {
            const service = (this.to === '') ? {name: 'Answered by', question: 'Who answers it?', says: 'A service of yours, on whichever machine it runs.', answer: this.service} : {name: 'In front', question: 'What stands in front of it?', says: `What ${this.to} answers there, a visitor sees once the wall says yes.`, answer: this.front || 'nothing'};
            return [
                {key: 'name', name: 'Name', question: 'Which name, at whose door?', says: 'A public name, and the machine it points at: that machine\'s web server hands it to the door.', answer: ((this.host === '') || (this.machine === '')) ? '' : `${this.host} at ${this.machine}`},
                Object.assign({key: 'service'}, service),
            ];
        },
        // The wall the service stands behind at every address, which a door asks in place of the
        // rule's own; null for none
        service_wall: function () {
            const found = this.state.services.find(v => v.name === this.service);
            return ((found === undefined) || (found.auth === undefined)) ? null : found.auth;
        },
        // What is asked before the name is answered; '' for nothing
        front: function () {
            return (this.service_wall === null) ? this.auth : this.service_wall;
        },
        // What may stand in front: any other service
        fronts: function () {
            return this.state.services.filter(v => v.name !== this.service);
        },
        // Why the name cannot be written at that door; '' when it can, as its own rule's can
        taken: function () {
            const host = this.host.toLowerCase();
            const is_own = (this.editing !== null) && (this.editing.machine === this.machine) && (this.editing.host === host);
            return is_own ? '' : door_name_taken(this.state.remotes, this.machine, host);
        },
        step_ok: function () {
            const is_page = (this.mode_now === 'page');
            if (this.host === '') {
                return {ok: false, why: 'The name first'};
            }
            if (this.machine === '') {
                return {ok: false, why: 'The machine whose door answers it first'};
            }
            if (this.taken !== '') {
                return {ok: false, why: this.taken};
            }
            if ((is_page || (this.step > 0)) && (this.service === '')) {
                return {ok: false, why: 'The service that answers it first'};
            }
            return {ok: true, why: ''};
        },
        // The machines, each with its door
        tiles: function () {
            return machine_tiles(this.state, false).map(function (tile) {
                const remote = this.state.remotes.find(v => v.name === tile.value);
                return Object.assign(tile, {lines: [remote.title || '', `door: ${door_said(remote)}`].filter(v => v !== ''), meter: null});
            }, this);
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // Enter in the name is Next, and Save where there is no next
        keydown_enter: function () {
            if ((this.mode_now === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            this.save();
        },
        // The rule written; one moved to another machine is taken off the old one after it
        save: async function () {
            if (this.step_ok.ok === false) {
                this.report(this.step_ok.why, true);
                return;
            }
            const editing = this.editing;
            const [host, machine, service, auth] = [this.host.toLowerCase(), this.machine, this.service, this.auth];
            const off = (this.rule !== null) && this.rule.off;
            this.busy = true;
            this.report('', false);
            let problem = await door_rules_write(machine, function (inbound) {
                if ((editing !== null) && (editing.machine === machine)) {
                    delete inbound[editing.host];
                }
                inbound[host] = door_rule_value(service, off, auth);
            });
            if ((problem === null) && (editing !== null) && (editing.machine !== machine)) {
                problem = await door_rules_write(editing.machine, function (inbound) {
                    delete inbound[editing.host];
                });
            }
            this.busy = false;
            if (problem !== null) {
                this.report(problem, true);
                return;
            }
            this.editing = {machine, host};
            this.report('saved', false);
            this.$emit('saved', {machine, host});
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
    },
    mounted: function () {
        if (this.rule === null) {
            this.$refs.host.focus({preventScroll: true});
        }
    },
};

export default door_form;
