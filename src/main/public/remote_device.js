import control_call from './control_call.js';
import device_fact_of from './device_fact_of.js';
import device_said from './device_said.js';
import snippet from './snippet.js';

// What opens each device by hand: the file, the rules and what udev looks at again, as the machine's
// agent has them (agent_device_open)
const DEVICES = {
    '/dev/kvm': {
        file: '/etc/udev/rules.d/90-serviceman-kvm.rules',
        rules: ['KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="<user>", OPTIONS+="static_node=kvm"'],
        trigger: '--name-match=kvm',
    },
    gpu: {
        file: '/etc/udev/rules.d/90-serviceman-card.rules',
        rules: ['KERNEL=="renderD*", SUBSYSTEM=="drm", OWNER="<user>"', 'KERNEL=="kfd", SUBSYSTEM=="kfd", OWNER="<user>"'],
        trigger: '--subsystem-match=drm --subsystem-match=kfd --sysname-match=\'renderD*\' --sysname-match=kfd',
    },
};

// A name the machine's agent writes into the rule (agent_device_open): any other, said by a machine,
// would be more than a name in a line a person runs with sudo
const RE_USER = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

// How a device of the machine stands, a fact of its Machine card: open to the apps that are given it,
// closed, or none. A video card is said by its nodes, and may be open with ROCm's closed beside it. A
// closed one is opened with a press where the machine has its root half, and by the lines under By hand
// anywhere: the same rule of udev's. An NVIDIA card has a line of its own, with the lines that open that
// one. Not there for a machine that runs no containers, and for an agent too old to say.
const remote_device = {
    template: `
<div v-if="(fact !== null)" :class="{wide: (hand_open || nvidia_open || (error !== ''))}">
    <dt>{{ fact.label }}</dt>
    <dd>
        <span v-if="((stands === 'none') && (device === 'gpu'))" class="muted" title="A virtual machine's card draws on the processor">{{ fact.value }}</span>
        <span v-else-if="(stands === 'none')" class="muted">no <code>{{ device }}</code> here to give an app</span>
        <template v-for="(part, i) in fact.parts" :key="part.said"><span v-if="(i > 0)" class="muted"> · </span><template v-for="(node, ii) in part.nodes" :key="node"><template v-if="(ii > 0)">, </template><code>{{ node }}</code></template> {{ part.said }}</template>
        <template v-if="(fact.closed.length > 0)">
            <template v-if="has_press"><span class="muted"> · </span><button type="button" class="link" :disabled="busy" :title="('Writes the rule under By hand, as root: ' + view.machine.user + ', who runs its agent, may open it, and so may an app that is given it')" @click="open">{{ (busy ? 'Opening…' : 'Open it') }}</button></template>
            <span class="muted"> · </span><button type="button" class="link" :aria-expanded="hand_open" @click="hand_open = (hand_open === false)">By hand</button>
            <p v-if="(error !== '')" class="bad">{{ error }}</p>
            <template v-if="hand_open">
                <p class="muted">A rule of udev's gives it to {{ view.machine.user }}, who runs the agent there, and so to an app that asks for it. It opens at once and stays open after a restart.<template v-if="(has_press === false)"> With the machine's root agent, which Configure installs, a press here does the same.</template></p>
                <snip :text="hand_text"/>
            </template>
        </template>
        <div v-if="(fact.nvidia !== null)">
            <code>nvidia.com/gpu=all</code> <span :title="fact.nvidia.title">{{ fact.nvidia.said }}</span>
            <template v-if="(fact.nvidia.lines.length > 0)">
                <span class="muted"> · </span><button type="button" class="link" :aria-expanded="nvidia_open" @click="nvidia_open = (nvidia_open === false)">By hand</button>
                <template v-if="nvidia_open">
                    <p v-if="(fact.nvidia.warning !== '')" class="bad">{{ fact.nvidia.warning }}</p>
                    <p v-else class="muted">Ubuntu, Debian <a href="https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html" target="_blank" rel="noopener">Other systems ↗</a></p>
                    <snip :text="fact.nvidia.lines.join('\\n')"/>
                </template>
            </template>
        </div>
    </dd>
</div>
`,
    components: {snip: snippet},
    // device: '/dev/kvm', or 'gpu', the video card
    props: ['view', 'device'],
    data: function () {
        return {busy: false, error: '', hand_open: false, nvidia_open: false};
    },
    computed: {
        // null where it is not said
        fact: function () {
            return device_fact_of(this.view.machine, this.device);
        },
        stands: function () {
            return device_said.stands(this.view.machine, this.device);
        },
        // What it says, to tell a change by
        parts_text: function () {
            return (this.fact === null) ? '' : this.fact.value;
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
        'fact.nvidia.said': function () {
            this.nvidia_open = false;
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
