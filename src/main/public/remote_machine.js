import control_call from './control_call.js';
import device_fact_of from './device_fact_of.js';
import machine_address_facts_of from './machine_address_facts_of.js';
import machine_block from './machine_block.js';
import machine_facts_of from './machine_facts_of.js';
import machine_system_facts_of from './machine_system_facts_of.js';
import machine_text_of from './machine_text_of.js';
import overview_card from './overview_card.js';
import remote_device from './remote_device.js';
import to_clipboard from './to_clipboard.js';

// How long the button says that it copied
const SAID_MS = 1500;

// The Machine card of a remote's Overview: the machine in blocks, System first, as its beats say it, then
// its hardware, and a button that copies all of it as text. The hardware is asked of its agent when the
// card opens and when the machine comes back, and comes in under System. While the machine is away its last
// answer stays. Given a key by its machine, so another machine's card starts afresh, and an answer that
// comes late is nobody's.
const remote_machine = {
    template: `
<overview-card icon="monitor" title="Machine">
    <template #aside>{{ view.machine.hostname }}</template>
    <template #action>
        <button type="button" @click="click_copy"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M4 16V5.5A1.5 1.5 0 0 1 5.5 4H16"/></svg><span data-words="Copy Copied Failed">{{ ((said === '') ? 'Copy' : said) }}</span></button>
    </template>
    <machine-block :block="system">
        <remote-device :view="view" device="/dev/kvm"/>
        <remote-device :view="view" device="gpu"/>
    </machine-block>
    <machine-block v-if="(addresses.facts.length > 0)" :block="addresses"/>
    <machine-block v-for="block in blocks" :key="block.title" :block="block"/>
    <p v-if="is_old" class="ov-block muted" :title="old_title">Agent too old <button type="button" class="link" @click="$emit('tab', 'configure')">Update</button></p>
    <p v-else-if="loading && (hardware === null)" class="ov-block muted">Loading…</p>
    <p v-else-if="(reason !== '') && is_online" class="ov-block"><span class="bad value-line">{{ reason }}</span><button type="button" class="link" @click="click_again">Retry</button></p>
    <p v-else-if="(reason !== '') && (hardware === null)" class="ov-block muted">{{ reason }}</p>
</overview-card>
`,
    components: {'machine-block': machine_block, 'overview-card': overview_card, 'remote-device': remote_device},
    props: ['view'],
    emits: ['tab'],
    data: function () {
        return {hardware: null, reason: '', loading: false, asked: 0, said: '', timer: null};
    },
    computed: {
        system: function () {
            return {title: 'System', facts: machine_system_facts_of(this.view, Date.now())};
        },
        addresses: function () {
            return {title: 'Addresses', facts: machine_address_facts_of(this.view.machine), is_lines: true};
        },
        blocks: function () {
            return (this.hardware === null) ? [] : machine_facts_of(this.hardware);
        },
        is_online: function () {
            return (this.view.phase === 'online');
        },
        is_old: function () {
            return (Array.isArray(this.view.machine.can) === false) || (this.view.machine.can.includes('hardware') === false);
        },
        old_title: function () {
            return `Agent ${this.view.agent_version || 'outdated'}`;
        },
        // Its hardware can be read: false turning true is a machine back, or its agent updated
        is_able: function () {
            return this.is_online && (this.is_old === false);
        },
    },
    methods: {
        // Only the last answer asked for is shown. What was read before stays when the next is not read
        refresh: async function () {
            if (this.is_old) {
                return;
            }
            let hardware = this.hardware;
            let reason = '';

            const asked = ++this.asked;
            this.loading = true;
            this.reason = '';
            try {
                hardware = await control_call(`/api/v1/remotes/${encodeURIComponent(this.view.name)}/hardware`, 'GET');
            }
            catch (error) {
                reason = error.message;
            }
            if (asked === this.asked) {
                this.hardware = hardware;
                this.reason = reason;
                this.loading = false;
            }
        },
        // The text is made when the button is pressed, so it has what the machine said last
        click_copy: async function () {
            const devices = ['/dev/kvm', 'gpu'].map(v => device_fact_of(this.view.machine, v)).filter(v => (v !== null));
            const system = {title: this.system.title, facts: this.system.facts.concat(devices)};
            const text = machine_text_of(this.view.title || this.view.name, new Date(), [system, this.addresses].filter(v => (v.facts.length > 0)).concat(this.blocks));
            this.said = (await to_clipboard(text)) ? 'Copied' : 'Failed';
            clearTimeout(this.timer);
            this.timer = setTimeout(this.said_forget, SAID_MS);
        },
        click_again: function () {
            this.refresh();
        },
        said_forget: function () {
            this.said = '';
        },
    },
    watch: {
        is_able: function (value) {
            if (value) {
                this.refresh();
            }
        },
    },
    mounted: function () {
        this.refresh();
    },
    unmounted: function () {
        clearTimeout(this.timer);
    },
};

export default remote_machine;
