import clock_of from './clock_of.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import format_ms from './format_ms.js';
import page_head from './page_head.js';
import state_pill from './state_pill.js';
import unread_note from './unread_note.js';

// tailscale's mark, nine dots, for its tiles
const TS_ICON = '<circle cx="5" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>';

// Four squares, the apps
const APPS_ICON = '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13v7M13 16.5h7"/>';

// What tailscale's BackendState means for serviceman, in a visitor's words, and its dot
const STATES = {
    Running: {text: 'connected', dot: 'running'},
    NeedsLogin: {text: 'sign-in required', dot: 'stopping'},
    NeedsMachineAuth: {text: 'admin approval required', dot: 'stopping'},
    Starting: {text: 'starting', dot: 'starting'},
    Stopped: {text: 'stopped', dot: 'failed'},
    NoState: {text: 'not started', dot: 'failed'},
};

// What the certificate is for, said while there is none
const WHAT_FOR = {name: 'Required for', value: 'microphone, camera, clipboard'};

// The calls to tailscale as the table shows them: the result takes the room, the time and how
// long fold away on a narrow screen
const COLUMNS = [
    {key: 'command', label: 'Command', wraps: true},
    {key: 'at', label: 'Time', room: 16, fold: 2},
    {key: 'ms', label: 'Duration', room: 10, align: 'right', fold: 1},
    {key: 'error', label: 'Result', room: 40, wraps: true},
];

// Everything serviceman does with tailscale, on one page: its name and address on the tailnet,
// the certificate the apps' own ports answer https with, the apps' names it answers on the
// tailnet, the way out to it, and every call it made to tailscale lately (tailscale_view). Asked
// when the page opens and again on Refresh: each ask is a call to tailscale too. On top, while
// the apps are on the tailnet, the switch that says their links are http everywhere or here
// alone ("apps": {"http_said"}), read from the page's state as it is polled.
const tailscale_pane = {
    template: `
<article id="detail" class="list tailscale">
    <page-head category="tailscale">
        <template #state><span v-if="(view !== null)" class="page-head-count"><span class="dot" :class="said.dot"/> {{ said.text }}</span></template>
        <template #acts>
            <button type="button" :disabled="loading" data-words="Refresh Loading…" @click="load">{{ ((loading && (view !== null)) ? 'Loading…' : 'Refresh') }}</button>
        </template>
    </page-head>
    <unread-note v-if="((view === null) || (error !== ''))" :trouble="error" card :under="[]" @again="load"/>
    <template v-if="(view !== null)">
        <!-- Not on a tailnet, or not signed in yet: one card that says so, as drawn -->
        <div v-if="(view.here === false)" class="card ts-state">
            <span class="ts-tile"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" v-html="TS_ICON"/></span>
            <div><b>Not installed</b><p class="muted">Docker image only</p></div>
        </div>
        <div v-else-if="(view.login_link !== null)" class="card ts-state">
            <span class="ts-tile warn"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" v-html="TS_ICON"/></span>
            <div><b>Not signed in</b><p class="muted"><a :href="view.login_link" target="_blank" rel="noopener">{{ view.login_link }}</a> or <code>TS_AUTHKEY</code></p></div>
        </div>
        <div v-if="http_switch_shown" class="tailscale-http">
            <label class="tailscale-http-label" for="tailscale-http-pick">HTTP warning</label>
            <select id="tailscale-http-pick" :value="(http_said ? 'on' : 'off')" :disabled="http_busy" @change="change_http_said($event.target.value === 'on')">
                <option value="on">All pages</option>
                <option value="off">Tailscale page only</option>
            </select>
            <span v-if="(https_off !== null)" class="tailscale-http-why">{{ https_off.why }} <a v-if="(https_off.link !== null)" :href="https_off.link.href" target="_blank" rel="noopener">{{ https_off.link.text }} ↗</a></span>
        </div>
        <p v-if="(http_error !== '')" class="bad tailscale-http-says">{{ http_error }}</p>
        <!-- How it stands on the tailnet, as drawn: a card each, its tile, what it is and one line;
             the rest of what is known under it, small, a fact a line -->
        <div v-if="view.here" class="ts-cards">
            <div v-for="card of cards" :key="card.key" class="card ts-card">
                <span class="ts-tile" :class="card.tone"><svg viewBox="0 0 24 24" width="22" height="22" :fill="((card.key === 'tailnet') ? 'currentColor' : 'none')" stroke="currentColor" :stroke-width="((card.key === 'tailnet') ? 0 : 2)" aria-hidden="true" v-html="card.icon"/></span>
                <div class="ts-card-body">
                    <b>{{ card.title }}</b>
                    <span :class="{mono: card.mono, bad: (card.tone === 'bad')}">{{ card.line }} <a v-if="(card.link !== null)" :href="card.link.href" target="_blank" rel="noopener">{{ card.link.text }} ↗</a></span>
                    <dl v-if="(card.facts.length > 0)" class="ts-facts">
                        <template v-for="fact of card.facts" :key="(fact.name + fact.value)"><dt>{{ fact.name }}</dt><dd>{{ fact.value }}</dd></template>
                    </dl>
                </div>
            </div>
        </div>
        <data-table framed title="Tailscale calls" :columns="COLUMNS" :rows="view.calls" :total="calls_total" :row_key="key_of" :under="[]" :name_of="(row => row.command)" :row_class="(row => ((row.error === null) ? '' : 'dt-bad'))" :foot="((view.calls.length === 0) ? null : [{text: (calls_total + ' ' + ((calls_total === 1) ? 'call' : 'calls')), tone: ''}])" empty="No calls">
            <template #cell="{row, column, more}">
                <template v-if="(column.key === 'at')">{{ time_of(row.at) }}</template>
                <span v-else-if="(column.key === 'command')"><code>{{ row.command }}</code><small v-if="(row.times > 1)" class="muted"> × {{ row.times }}<span :class="{'ts-call-since': (more === false)}"> since {{ time_of(row.first_at) }}</span></small></span>
                <template v-else-if="(column.key === 'ms')">{{ format_ms(row.ms) }}</template>
                <span v-else-if="(more && (row.error !== null))" class="bad">{{ row.error }}</span>
                <state-pill v-else :tone="((row.error === null) ? 'run' : 'bad')" :text="((row.error === null) ? 'ok' : row.error)"/>
            </template>
        </data-table>
    </template>
</article>
`,
    components: {'data-table': data_table, 'page-head': page_head, 'state-pill': state_pill, 'unread-note': unread_note},
    props: {
        state: {type: Object, required: true},
    },
    emits: ['saved'],
    data: function () {
        // view: what GET /api/v1/tailscale said last, null before; error: why the last ask failed
        // http_picked: the switch's pick while it is saved and until the page's state has it,
        // null otherwise; http_busy: it is being saved; http_error: why its last save was refused
        return {view: null, loading: false, error: '', http_picked: null, http_busy: false, http_error: '', COLUMNS, TS_ICON};
    },
    computed: {
        // The three cards, as drawn: on the tailnet and by what name, the certificate, the apps'
        // names; each {key, icon, tone, title, line, mono, link, facts}, facts [{name, value}]
        cards: function () {
            const view = this.view;
            const certificate = view.certificate;
            const on = (view.state === 'Running') && (view.error === null);
            const facts = view.addresses.map(v => ({name: 'Address', value: v}));
            if (view.magic_dns === false) {
                facts.push({name: 'MagicDNS', value: 'off'});
            }
            if (view.version !== null) {
                facts.push({name: 'Version', value: view.version});
            }
            facts.push({name: 'Proxy', value: view.proxy || 'none'});
            const tailnet = {key: 'tailnet', icon: TS_ICON, tone: on ? 'ok' : 'warn', title: capital(this.said.text), line: view.name || 'no name', mono: (view.name !== null), link: null, facts};
            const cert = {key: 'certificate', icon: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', tone: '', title: 'Certificate', line: '', mono: false, link: null, facts: []};
            if (certificate.wanted === false) {
                cert.line = 'off';
            }
            else if (certificate.held) {
                cert.line = `valid until ${this.day_of(certificate.until)}`;
                cert.facts.push({name: 'Domain', value: certificate.domain});
                if (certificate.asked_at !== null) {
                    cert.facts.push({name: 'Requested', value: this.time_of(certificate.asked_at)});
                }
            }
            // HTTPS off for the tailnet, as tailscale lists it: nothing asked, nothing refused
            else if (certificate.off === true) {
                cert.line = 'HTTPS off in tailnet';
                cert.link = ((this.https_off === null) || (this.https_off.link === null)) ? null : this.https_off.link;
                cert.facts.push(WHAT_FOR);
            }
            else if (certificate.error !== null) {
                cert.tone = 'bad';
                cert.line = `none: ${certificate.error}`;
                cert.link = ((this.https_off === null) || (this.https_off.link === null)) ? null : this.https_off.link;
                cert.facts.push(WHAT_FOR);
            }
            else {
                cert.line = 'no tailnet name';
            }
            const dns = view.apps_dns;
            const apps = {key: 'apps', icon: APPS_ICON, tone: '', title: 'App ports', line: (certificate.wanted === false) ? 'off' : 'on', mono: false, link: null, facts: [{name: 'apps.dns', value: 'not set'}]};
            if (dns !== null) {
                Object.assign(apps, {title: 'App names', line: dns.domain, mono: true, facts: [{name: 'Address', value: dns.address || 'none'}, {name: 'DNS port', value: dns.port}]});
            }
            return [tailnet, cert, apps];
        },
        // Every call made, a row repeated counted as many times as it was made
        calls_total: function () {
            return this.view.calls.reduce((total, row) => total + row.times, 0);
        },
        said: function () {
            if (this.view.here === false) {
                return {text: 'not installed', dot: 'stopped'};
            }
            if (this.view.error !== null) {
                return {text: this.view.error, dot: 'failed'};
            }
            return STATES[this.view.state] || {text: this.view.state || 'unknown', dot: 'stopped'};
        },
        // Why the apps' tailnet links are http, what mends it and the page that does, as Health
        // says it (problems_of_tailnet_cert), {why, fix, link}; null while nothing is missing.
        // Said here even while the switch keeps it off every other page
        https_off: function () {
            const certificate = this.view.certificate;
            return ((certificate.https_off === undefined) || (certificate.https_off === null)) ? null : certificate.https_off;
        },
        // Whether Services, Addresses, Health and the page of apps say that the apps' tailnet links
        // are http ("apps": {"http_said"}), or this page alone
        http_said: function () {
            return (this.http_picked !== null) ? this.http_picked : (this.state.apps.http_said !== false);
        },
        // The switch, wherever the apps are on the tailnet: with nothing to say it is harmless
        http_switch_shown: function () {
            return this.view.here && (this.state.apps.ports !== null);
        },
    },
    watch: {
        // The pick holds until the page's state says the same, then the config speaks again
        'state.apps.http_said': function () {
            if ((this.http_picked !== null) && ((this.state.apps.http_said !== false) === this.http_picked)) {
                this.http_picked = null;
            }
        },
    },
    methods: {
        load: async function () {
            this.loading = true;
            try {
                this.view = await control_call('/api/v1/tailscale', 'GET');
                this.error = '';
            }
            catch (error) {
                this.error = `Failed to load Tailscale: ${error.message}`;
            }
            finally {
                this.loading = false;
            }
        },
        // Said everywhere or on this page alone, kept in the config: at once, with no restart
        change_http_said: async function (said) {
            this.http_picked = said;
            this.http_busy = true;
            this.http_error = '';
            try {
                const answer = await fetch('/api/v1/apps', {method: 'PUT', body: JSON.stringify({http_said: said})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `HTTP ${answer.status}`);
                }
                // The state may have it already, and then no change comes to let the pick go
                if ((this.state.apps.http_said !== false) === said) {
                    this.http_picked = null;
                }
                this.$emit('saved');
            }
            catch (error) {
                this.http_picked = null;
                this.http_error = error.message;
            }
            finally {
                this.http_busy = false;
            }
        },
        // A call's step in its page's address: when it was first made, and what it was
        key_of: function (row) {
            return `${row.first_at}-${row.command.replace(/[^a-zA-Z0-9]+/g, '-')}`;
        },
        // To the second today, for the calls of one minute to be told apart
        time_of: function (ms) {
            return clock_of(ms, Date.now(), {seconds: true});
        },
        day_of: function (text) {
            return new Date(text).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
        },
        format_ms,
    },
    created: function () {
        this.load();
    },
};

// A state's first letter up: "connected" heads its card as "Connected"
function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export default tailscale_pane;
