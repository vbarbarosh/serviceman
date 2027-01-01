import answer_ms_said from './answer_ms_said.js';
import clock_of from './clock_of.js';
import data_table from './data_table.js';
import format_ms_ago from './format_ms_ago.js';
import load_run_live_said from './load_run_live_said.js';
import load_run_page from './load_run_page.js';
import load_run_said from './load_run_said.js';
import load_test_form from './load_test_form.js';
import moment_of from './moment_of.js';
import name_cell from './name_cell.js';
import page_under from './page_under.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

const CLOCK_ICON = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>';

// The rest of a load test's page: the run going now, every run before it, each with a page of
// its own, and the form that changes the test.
//
//     test     the test, as the status has it
//     state    the status
//     call     (method, url, body) => what it was refused for, '' when it was done
//
// Emits: saved(name), once the test is changed
const load_test_page = {
    template: `
<div v-if="(going !== null)" class="card svc-status">
    <div class="row-of svc-state">
        <state-pill :tone="load_run_said(going).tone" :text="load_run_said(going).text"/>
        <span class="muted">{{ load_run_live_said(going, state.now) }}</span>
    </div>
    <div class="meter"><i :style="{width: (Math.round(live_ratio*100) + '%')}"/></div>
    <dl v-if="(going.live !== null)" class="facts lt-live">
        <div><dt>Users</dt><dd>{{ going.live.vus.toLocaleString() }}</dd></div>
        <div><dt>Requests</dt><dd>{{ going.live.done.toLocaleString() }}</dd></div>
        <div><dt>Req/s</dt><dd>{{ live_rps.toLocaleString() }}</dd></div>
    </dl>
    <pre v-if="(going.lines.length > 0)" class="lt-lines">{{ going.lines.slice(-12).join('\\n') }}</pre>
</div>
<data-table title="Runs" :columns="run_columns" :rows="runs" row_key="id" :name_of="(v => clock_of(v.started_at, state.now))" :row_class="(v => ((load_run_said(v).tone === 'bad') ? 'dt-bad' : []))" :under="[step]" framed :empty_icon="CLOCK_ICON" empty_title="No runs">
    <template #cell="{row, column}">
        <name-cell v-if="(column.key === 'when')" :icon="CLOCK_ICON" :name="format_ms_ago(state.now - row.started_at)" :line="note_of(row)" :tone="((row.error === null) ? '' : 'bad')" :title="moment_of(row.started_at)"/>
        <state-pill v-else-if="(column.key === 'result')" :tone="load_run_said(row).tone" :text="load_run_said(row).text"/>
        <span v-else-if="((column.key === 'wake') && (row.wake_ms !== null))">{{ wake_text(row) }}</span>
        <template v-else-if="(row.result === null)"/>
        <template v-else-if="(column.key === 'reqs')">{{ row.result.reqs.toLocaleString() }}</template>
        <template v-else-if="(column.key === 'rps')">{{ Math.round(row.result.rps).toLocaleString() }}</template>
        <template v-else-if="(column.key === 'med')">{{ answer_ms_said(row.result.med_ms) }}</template>
        <span v-else-if="(column.key === 'p95')" :class="{bad: (row.result.p95_passed === false)}">{{ answer_ms_said(row.result.p95_ms) }}</span>
        <template v-else-if="(column.key === 'max')">{{ answer_ms_said(row.result.max_ms) }}</template>
        <span v-else-if="(column.key === 'errors')" :class="{bad: (row.result.errors_passed === false), 'dt-none': (row.result.errors === null)}">{{ (row.result.errors === null) ? '—' : ((Math.round(row.result.errors*1000)/10) + '%') }}</span>
    </template>
    <template #page="{row}">
        <load-run-page :key="row.id" :run="row"/>
    </template>
</data-table>
<under-page :at="[step, 'change']" name="Change">
    <load-test-form :test="test" :state="state" :call="call" @cancel="leave" @saved="saved"/>
</under-page>
`,
    components: {'data-table': data_table, 'load-run-page': load_run_page, 'load-test-form': load_test_form, 'name-cell': name_cell, 'state-pill': state_pill, 'under-page': under_page},
    props: {
        test: {type: Object, required: true},
        state: {type: Object, required: true},
        call: {type: Function, required: true},
    },
    emits: ['saved'],
    data: function () {
        return {CLOCK_ICON};
    },
    computed: {
        step: function () {
            return page_under.step_of(this.test.name);
        },
        // Its runs that ended, the newest first, and the one going now or null
        runs: function () {
            return (this.state.load_test_runs || []).filter(v => (v.test === this.test.name) && (v.ended_at !== null)).reverse();
        },
        going: function () {
            return (this.state.load_test_runs || []).find(v => (v.test === this.test.name) && (v.ended_at === null)) || null;
        },
        // Requests a second so far, of the run going now
        live_rps: function () {
            const {live} = this.going;
            return (live.ms === 0) ? 0 : Math.round(live.done/(live.ms/1000));
        },
        live_ratio: function () {
            return (this.going.live === null) ? 0 : Math.min(1, this.going.live.ms/this.going.duration_ms);
        },
        run_columns: function () {
            function result(run) {
                return (run.result === null);
            }
            return [
                {key: 'when', label: 'Started'},
                {key: 'result', label: 'Result', room: 16, phone: 'state'},
                {key: 'reqs', label: 'Requests', room: 10, fold: 6, hide: result},
                {key: 'rps', label: 'Req/s', room: 9, fold: 7, hide: result},
                {key: 'med', label: 'Median', room: 10, fold: 8, hide: result},
                {key: 'p95', label: 'p95', room: 10, fold: 4, hide: result},
                {key: 'max', label: 'Max', room: 10, fold: 3, hide: result},
                {key: 'errors', label: 'Errors', room: 9, fold: 5, hide: result},
                {key: 'wake', label: 'Cold start', room: 12, fold: 2, hide: v => (v.wake_ms === null)},
            ];
        },
    },
    methods: {
        answer_ms_said,
        clock_of,
        format_ms_ago,
        load_run_live_said,
        load_run_said,
        moment_of,
        // What a run has to say under its time: why it did not run, or what k6 complained of most
        note_of: function (run) {
            if (run.error !== null) {
                return run.error;
            }
            return ((run.said === undefined) || (run.said.length === 0)) ? '' : `${run.said[0].count.toLocaleString()} × ${run.said[0].text}`;
        },
        wake_text: function (run) {
            return (run.wake_ms < 50) ? 'running' : answer_ms_said(run.wake_ms);
        },
        leave: function () {
            page_under.leave();
        },
        saved: function (name) {
            this.$emit('saved', name);
        },
    },
};

export default load_test_page;
