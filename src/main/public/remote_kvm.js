import control_call from './control_call.js';
import kvm_said from './kvm_said.js';
import snippet from './snippet.js';

const RULE_FILE = '/etc/udev/rules.d/90-serviceman-kvm.rules';

// A name the machine's agent writes into the rule (agent_device_open): any other, said by a machine,
// would be more than a name in a line a person runs with sudo
const RE_USER = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

// How the machine's /dev/kvm stands, a fact of its Machine card: open to the apps that are given it,
// closed, or none. A closed one is opened with a press where the machine has its root half, and by
// the lines under By hand anywhere: the same rule of udev's. Not there for a machine that runs no
// containers, and for an agent too old to say.
const remote_kvm = {
    template: `
<div v-if="shown" :class="{wide: (hand_open || (error !== ''))}">
    <dt>Virtualization</dt>
    <dd>
        <span v-if="(stands === 'none')" class="muted">no <code>/dev/kvm</code> here to give an app</span>
        <template v-else><code>/dev/kvm</code> {{ (stands === 'open') ? 'open to apps' : 'closed to apps' }}</template>
        <template v-if="(stands === 'closed')">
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
    props: ['view'],
    data: function () {
        return {busy: false, error: '', hand_open: false};
    },
    computed: {
        stands: function () {
            return kvm_said.stands(this.view.machine);
        },
        shown: function () {
            return ['open', 'closed', 'none'].includes(this.stands) && (this.view.machine.docker !== null);
        },
        has_press: function () {
            const can = this.view.machine.can || [];
            return (this.view.phase === 'online') && can.includes('device_open') && can.includes('root');
        },
        hand_text: function () {
            const {user} = this.view.machine;
            return [
                `echo 'KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="${RE_USER.test(user || '') ? user : 'the-user-of-its-agent'}", OPTIONS+="static_node=kvm"' | sudo tee ${RULE_FILE}`,
                'sudo udevadm control --reload',
                'sudo udevadm trigger --name-match=kvm',
            ].join('\n');
        },
    },
    watch: {
        // Opened, by the press or by hand: what was said of a press is over
        stands: function () {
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
                await control_call(`/api/v1/remotes/${encodeURIComponent(this.view.name)}/devices/open`, 'POST', {device: '/dev/kvm'});
            }
            catch (error) {
                this.busy = false;
                this.error = error.message;
            }
        },
    },
};

export default remote_kvm;
