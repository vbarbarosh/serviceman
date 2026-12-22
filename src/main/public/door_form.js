import door_rule_value from './door_rule_value.js';
import door_rules_write from './door_rules_write.js';
import door_said from './door_said.js';
import machine_tile from './machine_tile.js';
import machine_tiles from './machine_tiles.js';
import step_frame from './step_frame.js';

// A name a machine's door answers, the service that takes it and the wall in front: a new one's,
// step by step, or one there is, changed on its own page.
//
//     rule    the rule changed, {machine, host, service, off, said}; null for a new one
//     state   the status: the machines and the services there are
//
// Emits: saved({machine, host}), once it is written; cancel
const door_form = {
    template: `
<step-frame :title="((rule === null) ? 'New door name' : '')" :steps="steps" :step="step" :mode="mode_now" :switchable="(rule === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" busy_label="Saving…" :create_label="((rule === null) ? 'Add the name' : 'Save')" @step="step_go" @mode="mode = $event" @cancel="$emit('cancel')" @create="save">
    <template #name>
        <div class="sf-field">
            <label for="door-host">Name</label>
            <input id="door-host" ref="host" v-model.trim="host" class="sf-mono" placeholder="echo.example.com" spellcheck="false">
            <p class="sf-hint"><code>*.example.com</code> stands for every name under it</p>
        </div>
        <div class="sf-field">
            <span class="sf-label">Answered at the door of</span>
            <div class="machine-cards" role="radiogroup" aria-label="The machine whose door answers the name">
                <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === machine)" @click="machine = item.value"/>
            </div>
        </div>
    </template>
    <template #service>
        <div class="sf-field">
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
            <select id="door-auth" v-model="auth">
                <option value="">nothing: anyone may reach it</option>
                <option v-for="item of state.services" :key="item.name" :value="item.name">{{ item.title || item.name }}</option>
            </select>
            <p class="sf-hint">an authwall, asked before anything else is touched: its no sends the visitor to sign in</p>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/></svg><span class="mono">{{ host || 'no name yet' }}</span></p>
        <p class="sum-line"><span>{{ (machine === '') ? 'at no door yet' : ('at the door of ' + machine) }}, {{ (service === '') ? 'answered by nothing yet' : ((service === '*') ? 'answered by the app whose address it is' : ('answered by ' + service)) }}</span></p>
        <p class="sum-line"><span>{{ (auth === '') ? 'nothing in front: anyone may reach it' : ('behind ' + auth) }}</span></p>
    </template>
    <template #note>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        rule: {type: Object, default: null},
        state: {type: Object, required: true},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        const rule = (this.rule === null) ? {machine: '', host: '', service: '', said: null} : this.rule;
        // `editing` is where the rule changed is written now, null for a new one
        return {host: rule.host, machine: rule.machine, service: rule.service, auth: rule.said || '', editing: (this.rule === null) ? null : {machine: rule.machine, host: rule.host}, step: 0, mode: 'steps', note: '', bad: false, busy: false};
    },
    computed: {
        mode_now: function () {
            return (this.rule === null) ? this.mode : 'page';
        },
        steps: function () {
            return [
                {key: 'name', name: 'Name', question: 'Which name, at whose door?', says: 'A public name, and the machine it points at: that machine\'s web server hands it to the door.', answer: ((this.host === '') || (this.machine === '')) ? '' : `${this.host} at ${this.machine}`},
                {key: 'service', name: 'Answered by', question: 'Who answers it?', says: 'A service of yours, on whichever machine it runs.', answer: this.service},
            ];
        },
        step_ok: function () {
            const is_page = (this.mode_now === 'page');
            if (this.host === '') {
                return {ok: false, why: 'The name first'};
            }
            if (this.machine === '') {
                return {ok: false, why: 'The machine whose door answers it first'};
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
