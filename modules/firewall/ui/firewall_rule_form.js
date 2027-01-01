import step_frame from '../../step_frame.js';

const ACTIONS = [
    {value: 'allow', label: 'Allow', says: '', icon: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>'},
    {value: 'deny', label: 'Deny', says: 'No answer', icon: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>'},
    {value: 'reject', label: 'Reject', says: 'Connection refused', icon: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'},
    {value: 'limit', label: 'Limit', says: 'Max 6 tries in 30 s', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'},
];
const DIRECTIONS = [
    {value: 'in', label: 'Incoming'},
    {value: 'out', label: 'Outgoing'},
];
const PROTOS = [
    {value: 'tcp', label: 'tcp'},
    {value: 'udp', label: 'udp'},
    {value: 'any', label: 'both'},
];
// A port, a range or a list of them, and an address or a network, as the module's server takes them
const RE_PORTS = /^\d{1,5}([:,]\d{1,5})*$/;
const RE_ADDRESS = /^([0-9.]{7,15}|[0-9a-fA-F:]{2,39})(\/\d{1,3})?$/;
const COMMENT_MAX = 200;

// A new rule of the machine's firewall, step by step: what it does, to which port, from where,
// and the ufw command it comes to, as a person would type it there.
//
//     base     where the module's API answers
//     active   whether the firewall is on: a rule added while it is off waits for that
//     ports    the ports the machine listens on, as firewall_ports lists them, for who holds the
//              one typed; [] while they are not known
//     stays    what still reaches the machine once its ssh is closed, or ''
//
// Emits: added(firewall, name), the firewall as the machine has it now and the rule's ports; cancel
const firewall_rule_form = {
    template: `
<step-frame title="New rule" :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" busy_label="Adding…" create_label="Add" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="add">
    <template #action>
        <div class="kind-tiles" role="radiogroup" aria-label="Action">
            <button v-for="item of ACTIONS" :key="item.value" type="button" role="radio" class="kind-tile" :class="{on: (item.value === action)}" :aria-checked="(item.value === action)" @click="action = item.value">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="item.icon"/></span>
                <b>{{ item.label }}</b>
                <span v-if="(item.says !== '')" class="muted">{{ item.says }}</span>
            </button>
        </div>
        <div class="sf-inline">
            <b>Direction</b>
            <span class="seg" role="radiogroup" aria-label="Direction">
                <button v-for="item of DIRECTIONS" :key="item.value" type="button" role="radio" :class="{on: (item.value === direction)}" :aria-checked="(item.value === direction)" @click="direction = item.value">{{ item.label }}</button>
            </span>
        </div>
    </template>
    <template #port>
        <div class="sf-field">
            <label for="fw-new-port">Port</label>
            <input id="fw-new-port" v-model.trim="port" class="sf-mono" :class="{wrong: (port_said !== '')}" placeholder="22" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="fw-new-port-says" @keydown.enter.prevent="keydown_enter">
            <p v-if="(port_said !== '')" id="fw-new-port-says" class="sf-hint bad">{{ port_said }}</p>
            <p v-else-if="(held_said !== '')" id="fw-new-port-says" class="sf-hint">{{ held_said }}</p>
            <p v-else id="fw-new-port-says" class="sf-hint">One port, <code>8000:8100</code> or <code>80,443</code></p>
        </div>
        <div class="sf-inline">
            <b>Protocol</b>
            <span class="seg" role="radiogroup" aria-label="Protocol">
                <button v-for="item of PROTOS" :key="item.value" type="button" role="radio" :class="{on: (item.value === proto)}" :aria-checked="(item.value === proto)" @click="proto = item.value">{{ item.label }}</button>
            </span>
        </div>
    </template>
    <template #from>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="fw-new-from">From</label>
                <input id="fw-new-from" v-model.trim="from" class="sf-mono" :class="{wrong: (from_said !== '')}" placeholder="anywhere" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="fw-new-from-says" @keydown.enter.prevent="keydown_enter">
                <p v-if="(from_said !== '')" id="fw-new-from-says" class="sf-hint bad">{{ from_said }}</p>
                <p v-else id="fw-new-from-says" class="sf-hint">Empty: anywhere. IP or CIDR</p>
            </div>
            <div class="sf-field">
                <label for="fw-new-comment">Comment</label>
                <input id="fw-new-comment" v-model.trim="comment" :class="{wrong: (comment_said !== '')}" placeholder="nginx" :maxlength="COMMENT_MAX" autocomplete="off" aria-describedby="fw-new-comment-says" @keydown.enter.prevent="keydown_enter">
                <p v-if="(comment_said !== '')" id="fw-new-comment-says" class="sf-hint bad">{{ comment_said }}</p>
                <p v-else id="fw-new-comment-says" class="sf-hint">Optional</p>
            </div>
            <template v-if="((mode === 'steps') && ready)">
                <div class="sf-code"><code>{{ command }}</code></div>
                <p v-if="closes_ssh" class="fw-closes">{{ closes_said }}</p>
            </template>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7l5 5-5 5M12 17h7"/></svg><span class="mono">{{ ready ? command : 'No port' }}</span></p>
        <p class="sum-line"><span>Added last, first match wins</span></p>
        <p v-if="(active === false)" class="sum-line"><span>Firewall is off</span></p>
        <p v-if="(ready && closes_ssh)" class="sum-line fw-closes">{{ closes_said }}</p>
    </template>
    <template #note>
        <span class="bad" role="status">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    props: {
        base: {type: String, required: true},
        active: {type: Boolean, required: true},
        ports: {type: Array, default: () => []},
        stays: {type: String, default: ''},
    },
    emits: ['added', 'cancel'],
    data: function () {
        return {ACTIONS, DIRECTIONS, PROTOS, COMMENT_MAX, action: 'allow', direction: 'in', port: '', proto: 'tcp', from: '', comment: '', step: 0, mode: 'steps', note: '', busy: false};
    },
    computed: {
        steps: function () {
            const [action, direction] = [ACTIONS.find(v => v.value === this.action), DIRECTIONS.find(v => v.value === this.direction)];
            const is_out = (this.direction === 'out');
            return [
                {key: 'action', name: 'Action', says: 'Added last, first match wins', answer: `${action.label} ${direction.label.toLowerCase()}`},
                {key: 'port', name: 'Port', says: is_out ? 'Remote port' : 'Local port', answer: ((this.port === '') || (this.port_said !== '')) ? '' : this.ports_name},
                {key: 'from', name: 'From', says: is_out ? 'Local address. Empty: any' : '', answer: (this.from_said === '') ? this.from : ''},
            ];
        },
        // 22/tcp, as a rule for it is called; 22 over both
        ports_name: function () {
            return (this.proto === 'any') ? this.port : `${this.port}/${this.proto}`;
        },
        port_said: function () {
            if (this.port === '') {
                return '';
            }
            if ((RE_PORTS.test(this.port) === false) || this.port.split(/[:,]/).some(v => (Number(v) < 1) || (Number(v) > 65535))) {
                return '1-65535, 8000:8100 or 80,443';
            }
            return (/[:,]/.test(this.port) && (this.proto === 'any')) ? 'Range or list: tcp or udp, not both' : '';
        },
        from_said: function () {
            return ((this.from === '') || RE_ADDRESS.test(this.from)) ? '' : 'IP or CIDR: 10.0.0.0/8';
        },
        comment_said: function () {
            return this.comment.includes('\'') ? 'No \' in a comment' : '';
        },
        // Who holds the port typed now, for a rule about what comes in
        held_said: function () {
            if ((this.direction === 'out') || (this.ports.length === 0) || (/^\d+$/.test(this.port) === false)) {
                return '';
            }
            const rows = this.ports.filter(v => (v.port === Number(this.port)) && ((this.proto === 'any') || (v.proto === this.proto)));
            const held = Array.from(new Set(rows.map(v => v.held).filter(v => (v !== ''))));
            if (rows.length === 0) {
                return `Nothing listens on ${this.ports_name}`;
            }
            return (held.length === 0) ? `In use: ${this.ports_name}` : `Used by ${held.join(', ')}`;
        },
        closes_ssh: function () {
            return ((this.action === 'deny') || (this.action === 'reject')) && (this.direction === 'in') && (this.proto !== 'udp') && ports_have(this.port, 22);
        },
        closes_said: function () {
            return `Blocks SSH (22) for ${(this.from === '') ? 'everyone' : this.from}, unless an earlier rule allows it${(this.stays === '') ? '' : `. ${this.stays}`}`;
        },
        // The words ufw is run with, as the module's server puts them together
        command: function () {
            const words = ['ufw', this.action].concat((this.direction === 'out') ? ['out'] : []);
            if ((this.from === '') && (this.comment === '')) {
                return words.concat(this.ports_name).join(' ');
            }
            words.push('from', this.from || 'any', 'to', 'any', 'port', this.port);
            if (this.proto !== 'any') {
                words.push('proto', this.proto);
            }
            if (this.comment !== '') {
                words.push('comment', /\s/.test(this.comment) ? `'${this.comment}'` : this.comment);
            }
            return words.join(' ');
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            const out = [];
            if (this.port === '') {
                out.push({key: 'port', text: 'Port required'});
            }
            for (const [key, text] of [['port', this.port_said], ['from', this.from_said], ['from', this.comment_said]]) {
                if (text !== '') {
                    out.push({key, text});
                }
            }
            return out;
        },
        ready: function () {
            return (this.waits.length === 0);
        },
        step_ok: function () {
            const key = this.steps[this.step].key;
            const why = this.waits.find(v => (this.mode === 'page') || (v.key === key));
            return (why === undefined) ? {ok: true, why: ''} : {ok: false, why: why.text};
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.note = '';
            this.step = index;
        },
        // Enter in a box is Next, and Add where there is no next
        keydown_enter: function () {
            if ((this.mode === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            this.add();
        },
        add: async function () {
            if (this.busy) {
                return;
            }
            if (this.ready === false) {
                this.note = this.waits[0].text;
                this.step = this.steps.findIndex(v => (v.key === this.waits[0].key));
                return;
            }
            this.busy = true;
            this.note = '';
            try {
                const answer = await fetch(`${this.base}/rules`, {method: 'POST', body: JSON.stringify({action: this.action, direction: this.direction, port: this.port, proto: this.proto, from: this.from, comment: this.comment})});
                const body = await answer.json();
                if (answer.ok === false) {
                    throw new Error(body.error);
                }
                this.$emit('added', body, this.ports_name);
            }
            catch (error) {
                this.note = error.message;
            }
            this.busy = false;
        },
    },
};

// Whether a port is among those a rule names: 22, 20:25, 22,80
function ports_have(ports, port)
{
    return ports.split(',').some(function (part) {
        const [from, to] = part.split(':').map(Number);
        return (port >= from) && (port <= ((to === undefined) ? from : to));
    });
}

export default firewall_rule_form;
