import remote_charts from './remote_charts.js';
import remote_machine from './remote_machine.js';
import to_clipboard from './to_clipboard.js';

// How long the Copy button says it copied
const COPIED_MS = 1500;

// A remote's Overview tab: what no other tab of its page shows. Its history, the remote as a
// card, and the raw state folded away at the end; its name, its state, its CPU, memory and disk
// and its uptime are the page's head. What a tab of its own shows is not said here
// again: its services are the Services tab, its agent and its updates Configure, its logs Logs.
// It is drawn again with every beat of the remote.
const remote_overview = {
    template: `
<article id="detail" class="ov-pane">
    <div class="ov">
        <p v-if="(view.machine === null)" class="muted">Not connected</p>
        <remote-charts v-if="(view.machine !== null)" :view="view" :charts="charts" @range="$emit('range', $event)" @tab="$emit('tab', $event)"/>
        <remote-machine v-if="(view.machine !== null)" :key="('machine-' + view.name)" :view="view" @tab="$emit('tab', $event)"/>
        <details class="card ov-raw" :open="raw_open">
            <summary @click.prevent="raw_toggle"><svg class="fold-mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><b>JSON</b><button type="button" data-words="Copy Copied" @click.stop.prevent="raw_copy">{{ (copied ? 'Copied' : 'Copy') }}</button></summary>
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
        // The raw state stays open while the pane is drawn again with every beat of the remote
        return {raw_open: false, copied: false, copied_timer: null};
    },
    computed: {
        raw: function () {
            return JSON.stringify(this.view, null, 4);
        },
    },
    methods: {
        raw_toggle: function () {
            this.raw_open = (this.raw_open === false);
        },
        // The text is taken when the button is pressed, so it is what the remote said last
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
