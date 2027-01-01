import CATEGORIES from './categories.js';
import answer_ms_said from './answer_ms_said.js';
import data_table from './data_table.js';
import format_ms_ago from './format_ms_ago.js';
import load_run_live_said from './load_run_live_said.js';
import load_run_said from './load_run_said.js';
import load_test_form from './load_test_form.js';
import load_test_page from './load_test_page.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import plural from './plural.js';
import remote_title_of from './remote_title_of.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

// Load tests: k6 sent at a service. A test is a number of users asking for one address for a
// while, run from a remote picked for it; each run is kept with what it measured.
const load_tests_pane = {
    template: `
<article id="detail" class="list load-tests">
    <page-head category="load-tests" :count="tests.length">
        <template #acts>
            <button type="button" class="primary" @click="click_new_test"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New test</button>
        </template>
    </page-head>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="test_columns" :rows="tests" row_key="name" :row_class="test_class" :under="[]" :note="note" :note_bad="bad" framed :foot="test_foot" :empty_icon="TESTS_ICON" empty_title="No load tests">
        <template #empty_act><button type="button" class="primary" @click="click_new_test"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New test</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'name')" :icon="TESTS_ICON" :name="row.name" :line="((last_of(row.name) === null) ? '' : last_said(last_of(row.name)))" :tone="(test_bad(row) ? 'bad' : '')"/>
            <button v-else-if="(column.key === 'service')" type="button" class="link" @click="$emit('select', row.service)">{{ row.service }}</button>
            <button v-else-if="(column.key === 'remote')" type="button" class="link" @click="$emit('remote', row.remote)">{{ remote_title_of(state.remotes, row.remote) }}</button>
            <template v-else-if="(column.key === 'load')">{{ load_text(row) }}</template>
            <span v-else-if="(['p95', 'rps'].includes(column.key) && (result_of(row) === null))" class="muted">—</span>
            <span v-else-if="(column.key === 'p95')" :class="{bad: (result_of(row).p95_passed === false)}">{{ answer_ms_said(result_of(row).p95_ms) }}</span>
            <template v-else-if="(column.key === 'rps')">{{ Math.round(result_of(row).rps).toLocaleString() }}</template>
            <state-pill v-else-if="(column.key === 'last')" :tone="((last_of(row.name) === null) ? 'idle' : load_run_said(last_of(row.name)).tone)" :text="((last_of(row.name) === null) ? 'never run' : load_run_said(last_of(row.name)).text)"/>
        </template>
        <!-- What it asks in full, on its page: the address, when it passes, how it was reached -->
        <template #details="{row}">
            <div class="wide">
                <dt>URL</dt>
                <dd><code>{{ (row.url_asked || 'none') }}</code><span v-if="(row.url === null)" class="muted"> default</span></dd>
            </div>
            <div class="wide">
                <dt>Thresholds</dt>
                <dd>{{ pass_text(row) }}</dd>
            </div>
            <div v-if="(via_of(row.name) !== null)" class="wide">
                <dt>Via</dt>
                <dd>{{ via_of(row.name) }}</dd>
            </div>
        </template>
        <template #actions="{row, ask}">
            <button v-if="(going_of(row.name) === null)" type="button" class="primary" :disabled="busy" @click="run(row)">Run</button>
            <button v-else type="button" :disabled="(busy || (going_of(row.name).phase === 'stopping'))" @click="stop(row)">Stop</button>
            <button type="button" @click="click_change(row)">Change…</button>
            <button type="button" class="danger" :disabled="(busy || (going_of(row.name) !== null))" @click="ask('Delete ' + row.name + '? All runs are deleted.', 'Delete', () => remove(row))">Delete…</button>
        </template>
        <template #page="{row}">
            <load-test-page :key="row.name" :test="row" :state="state" :call="call" @saved="saved"/>
        </template>
    </data-table>
    <under-page :at="['new']" name="New load test">
        <load-test-form :state="state" :call="call" @cancel="leave" @saved="made"/>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'load-test-form': load_test_form, 'load-test-page': load_test_page, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'under-page': under_page},
    props: ['state'],
    emits: ['remote', 'saved', 'select'],
    data: function () {
        return {busy: false, note: '', bad: false, TESTS_ICON: CATEGORIES.find(v => v.key === 'load-tests').icon};
    },
    computed: {
        // The test over when it last ran, its target, where it runs from, its load, what its last
        // run measured and how it went; on a phone the target and the remote share a line
        test_columns: function () {
            return [
                {key: 'name', label: 'Test'},
                {key: 'service', label: 'Target', room: 16, fold: 3},
                {key: 'remote', label: 'Remote', room: 14, fold: 1},
                {key: 'load', label: 'Load', room: 16, fold: 2, phone: 'hide'},
                {key: 'p95', label: 'p95', room: 9, fold: 5, align: 'right', phone: 'hide', hide: v => (this.result_of(v) === null)},
                {key: 'rps', label: 'Req/s', room: 9, fold: 4, align: 'right', phone: 'hide', hide: v => (this.result_of(v) === null)},
                {key: 'last', label: 'Status', room: 22, phone: 'state'},
            ];
        },
        // The footer: how many tests, running, and failed last time
        test_foot: function () {
            const running = this.tests.filter(v => this.going_of(v.name) !== null).length;
            const failed = this.tests.filter(v => this.test_bad(v)).length;
            const out = [{text: plural(this.tests.length, '# test', '# tests'), tone: ''}];
            if (running > 0) {
                out.push({text: `${running} running`, tone: ''});
            }
            if (failed > 0) {
                out.push({text: `${failed} failed`, tone: 'bad'});
            }
            return out;
        },
        tests: function () {
            return this.state.load_tests || [];
        },
        runs: function () {
            return this.state.load_test_runs || [];
        },
    },
    methods: {
        answer_ms_said,
        load_run_said,
        remote_title_of,
        last_of: function (name) {
            const found = this.runs.filter(v => v.test === name);
            return (found.length === 0) ? null : found[found.length - 1];
        },
        going_of: function (name) {
            return this.runs.find(v => (v.test === name) && (v.ended_at === null)) || null;
        },
        // How its last run reached the service, or null when it has not said
        via_of: function (name) {
            const last = this.runs.filter(v => (v.test === name) && (v.ended_at !== null)).pop();
            return ((last === undefined) || (last.via === undefined)) ? null : last.via;
        },
        load_text: function (test) {
            return `${test.vus} ${(test.vus === 1) ? 'user' : 'users'}, ${test.duration}`;
        },
        pass_text: function (test) {
            const items = [];
            if (test.p95_ms !== null) {
                items.push(`p95 < ${test.p95_ms} ms`);
            }
            if (test.errors_pct !== null) {
                items.push(`errors < ${test.errors_pct}%`);
            }
            return (items.length === 0) ? 'none' : items.join(', ');
        },
        // A test whose last run failed, or did not run
        test_bad: function (test) {
            const last = this.last_of(test.name);
            return (last !== null) && ['failed', 'error'].includes(last.phase);
        },
        test_class: function (test) {
            return this.test_bad(test) ? 'dt-bad' : [];
        },
        // The line under a test's name: how far its run is, or when the last one was
        last_said: function (run) {
            return (run.ended_at === null) ? load_run_live_said(run, this.state.now) : format_ms_ago(this.state.now - run.started_at);
        },
        // What a test's last run measured, null while it runs, or when it measured nothing
        result_of: function (test) {
            const last = this.last_of(test.name);
            return ((last === null) || (last.ended_at === null)) ? null : last.result;
        },
        click_new_test: function () {
            page_under.open(['new'], 'New load test');
        },
        click_change: function (test) {
            page_under.open([page_under.step_of(test.name), 'change'], 'Change');
        },
        leave: function () {
            page_under.leave();
        },
        // A new test goes on at its own page, where Run is
        made: function (name) {
            page_under.replace([page_under.step_of(name)]);
            this.$emit('saved');
        },
        // One changed: back on its page, at its new address when its name was changed
        saved: function (name) {
            page_under.leave();
            page_under.rename(name);
            this.$emit('saved');
        },
        run: function (test) {
            return this.ask_for('POST', `/api/v1/load-tests/${encodeURIComponent(test.name)}/run`);
        },
        stop: function (test) {
            return this.ask_for('POST', `/api/v1/load-tests/${encodeURIComponent(test.name)}/stop`);
        },
        remove: function (test) {
            return this.ask_for('DELETE', `/api/v1/load-tests/${encodeURIComponent(test.name)}`);
        },
        // One thing asked of serviceman from a row or its page: what it was refused for is said there
        ask_for: async function (method, url) {
            this.busy = true;
            this.note = await this.call(method, url);
            this.bad = (this.note !== '');
            this.busy = false;
            this.$emit('saved');
        },
        // One call to serviceman: '' when it did what was asked, else why not, without the place in
        // the config file the page did not show
        call: async function (method, url, body) {
            try {
                const answer = await fetch(url, {method, body: (body === undefined) ? undefined : JSON.stringify(body)});
                const outcome = await answer.json();
                return answer.ok ? '' : outcome.error.replace(/^load_tests\[[0-9]+\]\./, '');
            }
            catch {
                return 'No response, checking…';
            }
        },
    },
};

export default load_tests_pane;
