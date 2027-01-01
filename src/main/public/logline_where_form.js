import step_frame from './step_frame.js';

// The addresses the config takes for Logline: where lines are POSTed to is one with a path
const RE_ENDPOINT = /^https?:\/\/[^\s/]+\/[^\s?#]*$/;
const RE_VIEWER = /^https?:\/\/[^\s/]+(\/[^\s?#]*)?$/;

// Where Logline is, on a page of its own: the address every remote sends its lines to, the token
// serviceman asks it for theirs with, and where its viewer is; step by step while nobody has said,
// and on one page when it is changed.
//
//     logline   {endpoint, ui, viewer, admin, admin_kept} as the status has it, or null
//
// Emits: saved, once it is written; cancel
const logline_where_form = {
    template: `
<step-frame title="Connection" :steps="steps" :step="step" :mode="mode_now" :switchable="(logline === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" busy_label="Saving…" create_label="Save" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="save">
    <template #endpoint>
        <div class="sf-field">
            <label for="ll-endpoint">Endpoint</label>
            <input id="ll-endpoint" ref="endpoint" v-model.trim="endpoint" class="sf-mono" :class="{wrong: (endpoint_said !== '')}" inputmode="url" placeholder="http://logline:3000/lines" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="ll-endpoint-says" @keydown.enter.prevent="keydown_enter">
            <p v-if="(endpoint_said !== '')" id="ll-endpoint-says" class="sf-hint bad">{{ endpoint_said }}</p>
            <p v-else id="ll-endpoint-says" class="sf-hint">Reachable from all machines</p>
        </div>
    </template>
    <template #token>
        <div class="sf-field">
            <span class="sf-label-row">
                <label for="ll-token">Admin token</label>
                <button type="button" class="link" :aria-pressed="shown" aria-label="Show token" data-words="Show Hide" @click="click_show">{{ shown ? 'Hide' : 'Show' }}</button>
            </span>
            <input id="ll-token" v-model.trim="token" class="sf-mono" :type="(shown ? 'text' : 'password')" :placeholder="(is_kept ? 'set, type to replace' : 'ADMIN_TOKEN from logline/.env')" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="ll-token-says" @keydown.enter.prevent="keydown_enter">
            <p id="ll-token-says" class="sf-hint">Secret: <code>{{ secret }}</code><template v-if="(is_kept === false)">. Empty: existing secret</template></p>
        </div>
    </template>
    <template #viewer>
        <div class="sf-field">
            <label for="ll-viewer">Viewer</label>
            <input id="ll-viewer" v-model.trim="viewer" class="sf-mono" :class="{wrong: (viewer_said !== '')}" inputmode="url" placeholder="built-in" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="ll-viewer-says" @keydown.enter.prevent="keydown_enter">
            <p v-if="(viewer_said !== '')" id="ll-viewer-says" class="sf-hint bad">{{ viewer_said }}</p>
            <p v-else id="ll-viewer-says" class="sf-hint">Empty: built-in viewer</p>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 10h16M4 14h10M4 18h7"/></svg><span class="mono">{{ endpoint || 'no address' }}</span></p>
        <p class="sum-line"><span>{{ token_line }}</span></p>
        <p class="sum-line"><span>{{ (viewer === '') ? 'built-in viewer' : viewer }}</span></p>
    </template>
    <template #note>
        <span class="bad" role="status">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    props: {
        logline: {type: Object, default: null},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        const [endpoint, viewer] = (this.logline === null) ? ['', ''] : [this.logline.endpoint, this.logline.ui || ''];
        // shown: the token as it is, not in dots
        return {endpoint, token: '', viewer, shown: false, step: 0, mode: 'steps', note: '', busy: false};
    },
    computed: {
        mode_now: function () {
            return (this.logline === null) ? this.mode : 'page';
        },
        is_kept: function () {
            return (this.logline !== null) && this.logline.admin_kept;
        },
        // The name its token is kept under in the Secrets library
        secret: function () {
            return (this.logline === null) ? 'logline' : this.logline.admin;
        },
        endpoint_said: function () {
            return ((this.endpoint === '') || RE_ENDPOINT.test(this.endpoint)) ? '' : 'URL with a path: http://logline:3000/lines';
        },
        viewer_said: function () {
            return ((this.viewer === '') || RE_VIEWER.test(this.viewer)) ? '' : 'URL: http://logline:8081/';
        },
        token_line: function () {
            if (this.token !== '') {
                return `token: secret ${this.secret}`;
            }
            return this.is_kept ? `token: secret ${this.secret}, unchanged` : 'no token';
        },
        steps: function () {
            return [
                {key: 'endpoint', name: 'Address', says: '', answer: (this.endpoint_said === '') ? this.endpoint : ''},
                {key: 'token', name: 'Token', says: '', answer: ((this.token !== '') || this.is_kept) ? 'in Secrets' : ''},
                {key: 'viewer', name: 'Viewer', says: '', answer: (this.viewer_said === '') ? this.viewer : ''},
            ];
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            const found = [
                {key: 'endpoint', text: (this.endpoint === '') ? 'Address required' : this.endpoint_said},
                {key: 'viewer', text: this.viewer_said},
            ];
            return found.filter(v => (v.text !== ''));
        },
        step_ok: function () {
            const key = this.steps[this.step].key;
            const why = this.waits.find(v => (this.mode_now === 'page') || (v.key === key));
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
        click_show: function () {
            this.shown = (this.shown === false);
        },
        // Enter in a box is Next, and Save where there is no next
        keydown_enter: function () {
            if ((this.mode_now === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            this.save();
        },
        save: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                this.step = this.steps.findIndex(v => (v.key === this.waits[0].key));
                return;
            }
            this.busy = true;
            this.note = '';
            try {
                const answer = await fetch('/api/v1/logline', {method: 'PUT', body: JSON.stringify({endpoint: this.endpoint, admin_token: this.token, ui: this.viewer})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `HTTP ${answer.status}`);
                }
                this.$emit('saved');
            }
            catch (error) {
                this.note = error.message;
            }
            this.busy = false;
        },
    },
    mounted: function () {
        this.$refs.endpoint.focus({preventScroll: true});
    },
};

export default logline_where_form;
