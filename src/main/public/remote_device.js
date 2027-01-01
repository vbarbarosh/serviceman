import control_call from './control_call.js';
import device_said from './device_said.js';
import snippet from './snippet.js';

// Each device by what its fact is called, and what opens it by hand: the file, the rules and what udev
// looks at again, as the machine's agent has them (agent_device_open)
const DEVICES = {
    '/dev/kvm': {
        title: 'Virtualization',
        file: '/etc/udev/rules.d/90-serviceman-kvm.rules',
        rules: ['KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="<user>", OPTIONS+="static_node=kvm"'],
        trigger: '--name-match=kvm',
    },
    gpu: {
        title: 'Video card',
        file: '/etc/udev/rules.d/90-serviceman-card.rules',
        rules: ['KERNEL=="renderD*", SUBSYSTEM=="drm", OWNER="<user>"', 'KERNEL=="kfd", SUBSYSTEM=="kfd", OWNER="<user>"'],
        trigger: '--subsystem-match=drm --subsystem-match=kfd --sysname-match=\'renderD*\' --sysname-match=kfd',
    },
};

// What AMD's ROCm computes through, beside a card
const KFD = '/dev/kfd';

// A name the machine's agent writes into the rule (agent_device_open): any other, said by a machine,
// would be more than a name in a line a person runs with sudo
const RE_USER = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

// How a device of the machine stands, a fact of its Machine card: open to the apps that are given it,
// closed, or none. A video card is said by its nodes, and may be open with ROCm's closed beside it. A
// closed one is opened with a press where the machine has its root half, and by the lines under By hand
// anywhere: the same rule of udev's. Not there for a machine that runs no containers, and for an agent
// too old to say.
const remote_device = {
    template: `
<div v-if="shown" :class="{wide: (hand_open || (error !== ''))}">
    <dt>{{ title }}</dt>
    <dd>
        <span v-if="((stands === 'none') && (device === 'gpu'))" class="muted" title="NVIDIA's own driver gives a container nothing without NVIDIA's toolkit, and the card of a virtual machine draws on the processor: neither is one to an app">none here to give an app</span>
        <span v-else-if="(stands === 'none')" class="muted">no <code>{{ device }}</code> here to give an app</span>
        <template v-for="(part, i) in parts" :key="part.said"><span v-if="(i > 0)" class="muted"> · </span><template v-for="(node, ii) in part.nodes" :key="node"><template v-if="(ii > 0)">, </template><code>{{ node }}</code></template> {{ part.said }}</template>
        <template v-if="(closed.length > 0)">
            <template v-if="has_press"><span class="muted"> · </span><button type="button" class="link" :disabled="busy" :title="('Writes the rule under By hand, as root: ' + view.machine.user + ', who runs its agent, may open it, and so may an app that is given it')" @click="open">{{ (busy ? 'Opening…' : 'Open it') }}</button></template>
            <span class="muted"> · </span><button type="button" class="link" :aria-expanded="hand_open" @click="hand_open = (hand_open === false)">By hand</button>
            <p v-if="(error !== '')" class="bad">{{ error }}</p>
            <template v-if="hand_open">
                <p class="muted">A rule of udev's gives it to {{ view.machine.user }}, who runs the agent there, and so to an app that asks for it. It opens at once and stays open after a restart.<template v-if="(has_press === false)"> With the machine's root agent, which Configure installs, a press here does the same.</template></p>
                <snip :text="hand_text"/>
            </template>
        </template>
    </dd>
</div>
`,
    components: {snip: snippet},
    // device: '/dev/kvm', or 'gpu', the video card
    props: ['view', 'device'],
    data: function () {
        return {busy: false, error: '', hand_open: false};
    },
    computed: {
        title: function () {
            return DEVICES[this.device].title;
        },
        stands: function () {
            return device_said.stands(this.view.machine, this.device);
        },
        shown: function () {
            return ['open', 'closed', 'none'].includes(this.stands) && (this.view.machine.docker !== null);
        },
        // The nodes it is made of, and how each stands: {'/dev/dri/renderD128': 'open'}
        nodes: function () {
            if (this.stands === 'none') {
                return {};
            }
            return (this.device === 'gpu') ? (this.view.machine.gpu_nodes || {}) : {[this.device]: this.stands};
        },
        closed: function () {
            return Object.keys(this.nodes).filter(v => (this.nodes[v] !== 'open'));
        },
        // Those open, then those closed. ROCm's alone is given to no app: open beside a closed card, it
        // is not said
        parts: function () {
            const open = (this.stands === 'open') ? Object.keys(this.nodes).filter(v => (this.nodes[v] === 'open')) : [];
            const is_rocm = this.closed.every(v => (v === KFD));
            return [
                {nodes: open, said: 'open to apps'},
                {nodes: this.closed, said: is_rocm ? 'for ROCm, closed to apps' : 'closed to apps'},
            ].filter(v => (v.nodes.length > 0));
        },
        // The same as one text, to tell a change by
        parts_text: function () {
            return this.parts.map(v => `${v.nodes.join(', ')} ${v.said}`).join(' · ');
        },
        has_press: function () {
            const can = this.view.machine.can || [];
            return (this.view.phase === 'online') && can.includes('device_open') && can.includes('root');
        },
        hand_text: function () {
            const {file, rules, trigger} = DEVICES[this.device];
            const user = RE_USER.test(this.view.machine.user || '') ? this.view.machine.user : 'the-user-of-its-agent';
            return [
                `echo '${rules.map(v => v.replace('<user>', user)).join('\n')}' | sudo tee ${file}`,
                'sudo udevadm control --reload',
                `sudo udevadm trigger ${trigger}`,
            ].join('\n');
        },
    },
    watch: {
        // Opened, by the press or by hand: what was said of a press is over
        parts_text: function () {
            this.busy = false;
            this.error = '';
            this.hand_open = false;
        },
    },
    methods: {
        // The button stays as it is until the status says it is open, a moment after the answer
        open: async function () {
            this.busy = true;
            this.error = '';
            try {
                await control_call(`/api/v1/remotes/${encodeURIComponent(this.view.name)}/devices/open`, 'POST', {device: this.device});
            }
            catch (error) {
                this.busy = false;
                this.error = error.message;
            }
        },
    },
};

export default remote_device;
