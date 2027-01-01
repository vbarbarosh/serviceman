import clock_of from './clock_of.js';
import remote_charts from './remote_charts.js';
import remote_machine from './remote_machine.js';
import remote_unanswered_said from './remote_unanswered_said.js';
import to_clipboard from './to_clipboard.js';

// How long the Copy button says it copied
const COPIED_MS = 1500;

// A remote's Overview tab: what no other tab of its page shows. Its history, the machine as a
// card, and the raw state folded away at the end; its name, its state, its CPU, memory and disk
// and its uptime are the page's head. What a tab of its own shows is not said here
// again: its services are the Services tab, its agent and its updates Configure, its logs Logs.
// It is drawn again with every beat of the machine.
const remote_overview = {
    template: `
<article id="detail" class="ov-pane">
    <div class="ov">
        <p v-if="(unanswered_said !== '')" class="alert">{{ unanswered_said }}. What is below waits for it.</p>
        <p v-if="view.error" class="alert"><strong>Last error</strong> · {{ view.error }}</p>
        <p v-if="servermon_text" class="alert">{{ servermon_text }}</p>
        <p v-if="(view.machine === null)" class="muted">Nothing is known about this machine yet: what it is and its history show here once its agent dials in.</p>
        <remote-charts v-if="(view.machine !== null)" :view="view" :charts="charts" @range="$emit('range', $event)" @tab="$emit('tab', $event)"/>
        <remote-machine v-if="(view.machine !== null)" :key="('machine-' + view.name)" :view="view" @tab="$emit('tab', $event)"/>
        <details class="card ov-raw" :open="raw_open">
            <summary @click.prevent="raw_toggle"><svg class="fold-mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><b>Raw state</b><span class="muted">everything serviceman knows of it, as JSON</span><button type="button" @click.stop.prevent="raw_copy">{{ (copied ? 'Copied' : 'Copy') }}</button></summary>
            <pre v-if="raw_open">{{ raw }}</pre>
        </details>
    </div>
</article>
`,
    components: {'remote-charts': remote_charts, 'remote-machine': remote_machine},
    // charts: History's numbers as its page reads them, the head's reading among them
    // (remote_charts says their shape); @range: a span picked in History's head
    props: ['view', 'charts'],
    emits: ['range', 'tab'],
    data: function () {
        // The raw state stays open while the pane is drawn again with every beat of the machine
        return {raw_open: false, copied: false, copied_timer: null};
    },
    computed: {
        // Its calls waiting for answers while its link stays up, in words; '' while it answers
        unanswered_said: function () {
            return remote_unanswered_said(this.view);
        },
        // The numbers come from servermon on that machine: when they cannot, it says why, above them
        servermon_text: function () {
            const machine = this.view.machine;
            if ((this.view.phase !== 'online') || (machine === null) || (machine.servermon === null)) {
                return null;
            }
            if (machine.servermon.state === 'off') {
                return 'No numbers: servermon does not run here, as the agent keeps no log folder (SERVICEMAN_LOG_DIR).';
            }
            if (machine.servermon.state === 'silent') {
                const last_at = machine.servermon.last_at;
                return `No numbers: servermon ${(last_at === null) ? 'has written nothing yet' : `has been silent since ${clock_of(last_at)}`}. The agent starts it again within a minute.`;
            }
            return null;
        },
        raw: function () {
            return JSON.stringify(this.view, null, 4);
        },
    },
    methods: {
        raw_toggle: function () {
            this.raw_open = (this.raw_open === false);
        },
        // The text is taken when the button is pressed, so it is what the machine said last
        raw_copy: async function () {
            this.copied = await to_clipboard(this.raw);
            clearTimeout(this.copied_timer);
            this.copied_timer = setTimeout(this.copied_forget, COPIED_MS);
        },
        copied_forget: function () {
            this.copied = false;
        },
    },
    unmounted: function () {
        clearTimeout(this.copied_timer);
    },
};

export default remote_overview;
