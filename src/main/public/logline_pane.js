import data_table from './data_table.js';
import format_ms from './format_ms.js';
import logline_days from './logline_days.js';
import logline_stage from './logline_stage.js';
import logline_where_form from './logline_where_form.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import service_dot from './service_dot.js';
import service_state_word from './service_state_word.js';
import state_pill from './state_pill.js';
import state_tone_of from './state_tone_of.js';
import under_page from './under_page.js';

// Logline: where every line of every remote flows. Not a service like the rest — the one place
// the fleet's logs end up — so it has a page of its own: how it stands, where it is and how it is
// on its machine, what its lines take day by day, and how each remote's sending stands. Where it
// is is said on a page under it, /logline/where.
const logline_pane = {
    template: `
<article id="detail" class="logline">
    <page-head category="logline"/>
    <!-- How it stands, in one band: its pill, what that means, and the ways to it at the right end -->
    <div class="card ll-state">
        <state-pill :tone="state_tone_of(head.pill)" :text="head.text"/>
        <span class="muted">{{ head.detail }}</span>
        <span class="ll-state-acts">
            <button v-if="(service !== null)" type="button" @click="$emit('select', service.name)">Its service page</button>
            <button v-if="(logline === null)" type="button" class="primary" @click="click_say_where_it_is">Say where it is</button>
            <button v-else type="button" class="primary" @click="viewer_open">Open Logline ↗</button>
        </span>
    </div>
    <div v-if="(logline !== null)" class="card">
        <div class="card-head">
            <h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 10h16M4 14h10M4 18h7"/></svg>Where Logline is</h2>
            <button type="button" @click="click_change">Change</button>
        </div>
        <div class="card-body ll-body">
            <dl class="facts ll-where">
                <div>
                    <dt>Endpoint</dt>
                    <dd><code>{{ logline.endpoint }}</code></dd>
                </div>
                <div>
                    <dt>Admin token</dt>
                    <dd>
                        <span v-if="logline.admin_kept">kept in the Secrets library as <code>{{ logline.admin }}</code></span>
                        <span v-else class="bad">not kept — remotes cannot be given tokens until it is</span>
                    </dd>
                </div>
                <div>
                    <dt>Viewer</dt>
                    <dd><code v-if="(logline.ui !== null)">{{ logline.ui }}</code><span v-else class="muted">serviceman's own, at <code>{{ logline.viewer }}</code> of this page</span></dd>
                </div>
                <div>
                    <dt>On its machine</dt>
                    <dd>
                        <span v-if="(place === null)" class="muted"><span class="spin"/>looking…</span>
                        <span v-else-if="(place_found === false)" class="muted">not known</span>
                        <template v-else><code>{{ place.dir }}</code> on {{ place.remote }}, <span :class="((place.differs === 0) ? 'muted' : 'busy')">{{ place_says }}</span></template>
                    </dd>
                </div>
            </dl>
            <p v-if="((place !== null) && (place_found === false))" class="muted">{{ place.error }}</p>
        </div>
    </div>
    <!-- Logline on its machine, made the same as the one serviceman carries: no terminal needed.
         A card of its own only while there is something to put there, or a run to read -->
    <div v-if="((place_changed.length > 0) || (run !== null))" class="card">
        <div class="card-head">
            <h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5v.01M7 16.5v.01"/></svg>On its machine</h2>
            <button v-if="(updating || (place_changed.length > 0))" type="button" class="primary" :disabled="updating" title="Put the files that differ on Logline's machine and start it again there" @click="update"><span v-if="updating" class="spin"/>{{ (updating ? 'Updating…' : 'Update Logline') }}</button>
        </div>
        <div class="card-body ll-body">
            <template v-if="(place_changed.length > 0)">
                <p><code>{{ place.dir }}</code> on {{ place.remote }}: <span class="busy">{{ place_says }}</span></p>
                <ul class="logline-files">
                    <li v-for="item of place_changed.slice(0, 8)" :key="item.path"><code>{{ item.path }}</code> <span class="muted">{{ (item.state === 'missing') ? 'not there' : 'older there' }}</span></li>
                    <li v-if="(place_changed.length > 8)" class="muted">and {{ place_changed.length - 8 }} more</li>
                </ul>
            </template>
            <template v-if="(run !== null)">
                <p v-if="((run.step !== null) && updating)" class="muted">{{ run.step.at }} of {{ run.step.of }}: {{ run.step.name }}</p>
                <pre v-if="(run.text !== '')" class="logline-run">{{ run.text }}</pre>
                <p v-if="(updating === false)" :class="((run.phase === 'done') ? 'muted' : 'bad')">{{ run.said }}</p>
            </template>
        </div>
    </div>
    <logline-days v-if="(logline !== null)" :viewer="logline.viewer"/>
    <!-- Each remote, how its sending stands, in a card: its title, the table, and what a remote's
         own Logs tab does at its foot -->
    <div class="card list-card">
        <div class="card-head"><h2>Remotes <span class="muted">{{ rows.length }}</span></h2></div>
        <data-table class="dt-banded" :columns="columns" :rows="rows" row_key="name" :on_row="(row => $emit('remote', row.name))" actions_label="Change" empty="No remotes yet. Logs come from remotes, where an agent runs: add a remote first.">
            <template #cell="{row, column}">
                <button v-if="(column.key === 'name')" type="button" class="link" :title="('The Logs tab of ' + row.title)" @click="$emit('remote', row.name)">{{ row.title }}</button>
                <state-pill v-else-if="(column.key === 'stage')" :tone="state_tone_of(row.stage.pill)" :text="row.stage.text" :title="row.stage.detail"/>
                <template v-else-if="(column.key === 'sent')">{{ row.sent }}</template>
                <span v-else-if="(column.key === 'waiting')" :class="{busy: row.behind}">{{ row.waiting }}</span>
                <span v-else-if="(column.key === 'last')" :class="{bad: row.held}">{{ row.last }}</span>
            </template>
            <template #actions="{row}">
                <button v-if="row.off" type="button" :disabled="busy" @click="send(row.name)">Send its logs</button>
            </template>
        </data-table>
        <div class="dt-foot list-foot"><span :class="{bad}">{{ note || 'A remote is switched off on its own Logs tab, where it is asked twice: what is written while it is off is never sent.' }}</span></div>
    </div>
    <under-page :at="['where']" name="Where Logline is">
        <logline-where-form :logline="logline" @saved="saved" @cancel="leave"/>
        <!-- Taking it away is asked where it is changed: nothing on Logline itself is touched -->
        <section v-if="(logline !== null)" class="card ll-away">
            <h2>Take Logline away</h2>
            <p>No remote sends a line until it is back, and what is written meanwhile is never sent. Logline itself, and what it keeps, stay as they are.</p>
            <div class="row-of">
                <button v-if="(asking_away === false)" type="button" class="danger" @click="asking_away = true">Take it away…</button>
                <template v-else>
                    <button type="button" class="danger" :disabled="busy" @click="click_take_it_away">Take it away</button>
                    <button type="button" :disabled="busy" @click="asking_away = false">Keep it</button>
                </template>
                <span v-if="(away_error !== '')" class="bad" role="status">{{ away_error }}</span>
            </div>
        </section>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'logline-days': logline_days, 'logline-where-form': logline_where_form, 'page-head': page_head, 'state-pill': state_pill, 'under-page': under_page},
    props: ['state'],
    emits: ['remote', 'saved', 'select'],
    data: function () {
        return {
            busy: false,
            note: '',
            bad: false,
            // Whether Take it away was pressed once, and why it could not be done
            asking_away: false,
            away_error: '',

            // Where Logline runs and how its files there compare ({error} when it is not found),
            // and the update going or last made
            place: null,
            run: null,
        };
    },
    computed: {
        // The Remotes table's columns, each that may fold with when
        columns: function () {
            return [
                {key: 'name', label: 'Remote', wraps: true},
                {key: 'stage', label: 'Status'},
                {key: 'sent', label: 'Sent', fold: 1, hide: v => (v.sent === '')},
                {key: 'waiting', label: 'Waiting', fold: 2, hide: v => (v.waiting === '')},
                {key: 'last', label: 'Last sent'},
            ];
        },
        place_changed: function () {
            return ((this.place === null) || (this.place.files === undefined)) ? [] : this.place.files.filter(v => (v.state !== 'same'));
        },
        // Whether serviceman found the machine Logline is on, and its folder there
        place_found: function () {
            return (this.place !== null) && (this.place.error === undefined);
        },
        // How the Logline there stands beside the one serviceman carries
        place_says: function () {
            if (this.place.differs === 0) {
                return 'the same as the one serviceman carries';
            }
            return `${this.place.differs} ${(this.place.differs === 1) ? 'file differs' : 'files differ'} from the one serviceman carries`;
        },
        updating: function () {
            return (this.run !== null) && (this.run.phase === 'running');
        },
        logline: function () {
            return (this.state.logline === undefined) ? null : this.state.logline;
        },
        // The service Logline itself runs as: the one called logline, or the one whose address
        // the viewer is on
        service: function () {
            const named = this.state.services.find(v => v.name === 'logline');
            if (named !== undefined) {
                return named;
            }
            const host = viewer_host(this.logline);
            return this.state.services.find(v => (v.publish !== undefined) && (v.publish !== null) && (v.publish.hosts || []).includes(host)) || null;
        },
        // One word for how Logline stands, and a sentence for why
        head: function () {
            if (this.logline === null) {
                return {pill: 'failed', text: 'Not set', detail: 'Nobody has said where Logline is: no remote sends anything until somebody does.'};
            }
            const sending = this.state.remotes.filter(v => v.logline.logs === 'all').length;
            const sending_text = `${sending} of ${this.state.remotes.length} ${(this.state.remotes.length === 1) ? 'remote sends' : 'remotes send'} to it`;
            if (this.service === null) {
                return {pill: 'running', text: 'Set', detail: sending_text};
            }
            const where = remote_title(this.state.remotes, this.service.remotes);
            return {pill: service_dot(this.service, this.state.remotes), text: service_state_word(this.service, this.state.remotes), detail: `${sending_text} · runs as ${this.service.name}${(where === '') ? '' : ` on ${where}`}`};
        },
        rows: function () {
            const now = Date.now();
            return this.state.remotes.map(function (item) {
                const status = item.logline.status;
                const counting = (item.logline.logs === 'all') && (status !== null) && status.collecting;
                return {
                    name: item.name,
                    title: item.title || item.name,
                    stage: logline_stage(item),
                    off: (item.logline.logs === 'off'),
                    sent: counting ? status.sent.lines.toLocaleString('en-US') : '',
                    waiting: counting ? status.waiting.lines.toLocaleString('en-US') : '',
                    behind: counting && (status.waiting.lines > 0),
                    last: (counting && (status.last_sent_at !== null)) ? `${format_ms(Math.max(0, now - Date.parse(status.last_sent_at)))} ago` : '',
                    held: counting && (status.last_answer !== null) && (status.last_answer !== 'ok'),
                };
            });
        },
    },
    mounted: function () {
        this.place_read();
    },
    methods: {
        state_tone_of,
        place_read: async function () {
            try {
                const answer = await fetch('/api/v1/logline/place');
                const body = await answer.json();
                this.place = answer.ok ? body : {error: body.error};
            }
            catch {
                this.place = {error: 'serviceman did not answer'};
            }
        },
        // The update as it goes: one JSON object a line, {step, steps, name, text}, {text} and
        // last {end, said}
        update: async function () {
            this.run = {phase: 'running', step: null, text: '', said: ''};
            const run = this.run;
            try {
                const answer = await fetch('/api/v1/logline/update', {method: 'POST'});
                const reader = answer.body.getReader();
                const decoder = new TextDecoder();
                let held = '';
                for (;;) {
                    const part = await reader.read();
                    if (part.done) {
                        break;
                    }
                    held += decoder.decode(part.value, {stream: true});
                    const lines = held.split('\n');
                    held = lines.pop();
                    for (const line of lines) {
                        run_line(run, line);
                    }
                }
                run_line(run, held);
                if (run.phase === 'running') {
                    run.phase = 'failed';
                    run.said = 'the answer stopped before the end';
                }
            }
            catch {
                run.phase = 'failed';
                run.said = 'the answer never came back';
            }
            await this.place_read();
        },
        viewer_open: function () {
            window.open(this.logline.viewer, '_blank', 'noopener');
        },
        // On is one click: nothing is lost by sending. Off is asked on the remote's own tab.
        send: async function (name) {
            this.busy = true;
            this.report('', false);
            try {
                const answer = await fetch(`/api/v1/remotes/${encodeURIComponent(name)}/logs`, {method: 'PUT', body: JSON.stringify({logs: 'all'})});
                if (answer.ok === false) {
                    this.report((await answer.json()).error, true);
                }
            }
            catch {
                this.report('the answer never came back — the page says what landed within a second', true);
            }
            finally {
                this.busy = false;
            }
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
        click_say_where_it_is: function () {
            page_under.open(['where'], 'Where Logline is');
        },
        click_change: function () {
            page_under.open(['where'], 'Where Logline is');
        },
        click_take_it_away: async function () {
            this.busy = true;
            this.away_error = '';
            try {
                const answer = await fetch('/api/v1/logline', {method: 'PUT', body: JSON.stringify({endpoint: ''})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `serviceman answered ${answer.status}`);
                }
                this.asking_away = false;
                this.saved();
            }
            catch (error) {
                this.away_error = error.message;
            }
            this.busy = false;
        },
        leave: function () {
            this.asking_away = false;
            page_under.leave();
        },
        saved: function () {
            this.leave();
            this.$emit('saved');
        },
    },
};

// "http://logline.localhost:3000/" -> "logline.localhost"; null when the viewer is not set
function viewer_host(logline)
{
    if ((logline === null) || (logline.ui === null)) {
        return null;
    }
    try {
        return new URL(logline.ui).hostname;
    }
    catch {
        return null;
    }
}

function remote_title(remotes, names)
{
    const name = (Array.isArray(names) && (names.length > 0)) ? names[0] : null;
    const found = remotes.find(v => v.name === name);
    return (found === undefined) ? (name || '') : (found.title || found.name);
}

function run_line(run, line)
{
    if (line.trim() === '') {
        return;
    }
    const item = JSON.parse(line);
    if (item.step !== undefined) {
        run.step = {at: item.step, of: item.steps, name: item.name};
    }
    if (item.text !== undefined) {
        run.text += `${item.text}\n`;
    }
    if (item.end !== undefined) {
        run.phase = item.end;
        run.said = item.said;
    }
}

export default logline_pane;
