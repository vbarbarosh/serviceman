import MACHINE_ICONS from './machine_icons.js';
import machine_tile from './machine_tile.js';
import machine_tiles from './machine_tiles.js';
import step_frame from './step_frame.js';

const ICONS = {
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5M16 4.5a3.5 3.5 0 0 1 0 7M18 13.8c2 .9 3.5 3 3.5 6.2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    limit: '<path d="M5 12l5 5 9-10"/>',
};

// A load test: which service, how many users for how long and from which machine, when it
// passes, its name: a new one's, step by step, or one there is, changed.
//
//     test     the test changed, as the status has it; null for a new one
//     state    the status: the services, the machines, the tests there are
//     call     (method, url, body) => what it was refused for, '' when it was done
//
// Emits: saved(name), once it is written; cancel
const load_test_form = {
    template: `
<step-frame :title="((test === null) ? 'New load test' : ('Change ' + test.name))" :steps="steps" :step="step" :mode="mode_now" :switchable="(test === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" :create_label="((test === null) ? 'Create' : 'Save')" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="save">
    <template #target>
        <div class="sf-field">
            <label for="lt-service">Service</label>
            <select id="lt-service" v-model="form.service" @change="form_service_picked">
                <option v-for="item of service_options" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
            <p v-if="(service_options.length === 0)" class="sf-hint warn">No services</p>
        </div>
        <div class="sf-field">
            <label for="lt-url">URL</label>
            <input id="lt-url" v-model.trim="form.url" class="sf-mono" :placeholder="(address_of(form.service) || 'http://…')" spellcheck="false">
        </div>
    </template>
    <template #load>
        <div class="sf-counts">
            <div class="sf-count">
                <label for="lt-vus">Users</label>
                <input id="lt-vus" v-model.number="form.vus" type="number" min="1" max="1000" class="sf-count-value">
                <input v-model.number="form.vus" type="range" min="1" max="200" aria-label="Users">
            </div>
            <div class="sf-count">
                <label for="lt-for">Duration</label>
                <span class="sf-count-value-row"><input id="lt-for" v-model.lazy.trim="form.duration" class="sf-count-value" placeholder="30s" spellcheck="false"></span>
                <input v-model.number="duration_secs" type="range" min="5" max="600" step="5" aria-label="Duration, in seconds">
            </div>
        </div>
        <h3 class="sf-sub">Machine</h3>
        <div v-if="(tiles.length > 0)" class="machine-cards" role="radiogroup" aria-label="The machine k6 runs on">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === form.remote)" @click="form.remote = item.value"/>
        </div>
        <p v-else class="sf-hint warn">No machines</p>
    </template>
    <template #passes>
        <div class="sf-row">
            <div class="sf-field">
                <label for="lt-p95">p95, ms</label>
                <input id="lt-p95" v-model.number="form.p95_ms" type="number" min="1">
            </div>
            <div class="sf-field">
                <label for="lt-errors">Errors, %</label>
                <input id="lt-errors" v-model.number="form.errors_pct" type="number" min="0" max="100" step="0.1">
            </div>
        </div>
    </template>
    <template #check>
        <div v-if="(mode_now === 'steps')" class="check-rows">
            <div v-for="row of check_rows" :key="row.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/>
                <span class="cr-text"><span>{{ row.title }}</span><span class="muted">{{ row.text }}</span></span>
                <button type="button" class="link" @click="step = row.step">Change</button>
            </div>
        </div>
        <div class="sf-field">
            <label for="lt-name">Name</label>
            <input id="lt-name" v-model.trim="form.name" class="sf-mono" spellcheck="false">
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg><span class="sum-name">Name</span><span class="mono">{{ form.name || 'no name' }}</span></p>
        <p v-for="row of sum_rows" :key="row.name" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><span class="sum-name">{{ row.name }}</span><span>{{ row.value }}</span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        test: {type: Object, default: null},
        state: {type: Object, required: true},
        call: {type: Function, required: true},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        return {form: form_from(this.test, this.state), step: 0, mode: 'steps', note: '', busy: false};
    },
    computed: {
        // A change is one page; a new one step by step, or one page
        mode_now: function () {
            return (this.test === null) ? this.mode : 'page';
        },
        // Target, Load, Thresholds, then Review, which on one page is its name alone
        steps: function () {
            const form = this.form;
            const check = (this.mode_now === 'steps') ? {name: 'Review', answer: ''} : {name: 'Name', answer: form.name};
            return [
                {key: 'target', name: 'Target', answer: (form.url !== '') ? form.url : form.service},
                {key: 'load', name: 'Load', answer: `${form.vus} users, ${form.duration}`},
                {key: 'passes', name: 'Thresholds', answer: `p95 < ${form.p95_ms} ms`},
                Object.assign({key: 'check'}, check),
            ];
        },
        check_rows: function () {
            const form = this.form;
            return [
                {key: 'target', step: 0, title: 'Target', icon: ICONS.target, text: (form.url === '') ? form.service : form.url},
                {key: 'load', step: 1, title: 'Load', icon: ICONS.users, text: `${form.vus} users, ${form.duration}, ${form.remote}`},
                {key: 'passes', step: 2, title: 'Thresholds', icon: ICONS.limit, text: `p95 < ${form.p95_ms} ms, errors < ${form.errors_pct}%`},
            ];
        },
        // The same on one page, a value a line: [{name, icon, value}]
        sum_rows: function () {
            const form = this.form;
            return [
                {name: 'Target', icon: ICONS.target, value: (form.url === '') ? form.service : form.url},
                {name: 'Users', icon: ICONS.users, value: form.vus},
                {name: 'Duration', icon: ICONS.clock, value: form.duration},
                {name: 'Machine', icon: MACHINE_ICONS.server, value: form.remote || 'none'},
                {name: 'p95', icon: ICONS.limit, value: `< ${form.p95_ms} ms`},
                {name: 'Errors', icon: ICONS.limit, value: `< ${form.errors_pct}%`},
            ];
        },
        // What the open step wants before Next
        step_ok: function () {
            const form = this.form;
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const is_page = (this.mode_now === 'page');
            if ((is_page || (key === 'target')) && (form.service === '')) {
                return {ok: false, why: 'Service required'};
            }
            if ((is_page || (key === 'load')) && ((form.remote === '') || (Number(form.vus) < 1) || (form.duration === ''))) {
                return {ok: false, why: 'Users, duration and machine required'};
            }
            if ((is_page || (key === 'passes')) && ((Number(form.p95_ms) < 1) || (form.errors_pct === ''))) {
                return {ok: false, why: 'Both values required'};
            }
            return {ok: true, why: ''};
        },
        service_options: function () {
            return this.state.services.map(v => ({value: v.name, label: v.name}));
        },
        // Each machine k6 may run from
        tiles: function () {
            return machine_tiles(this.state, false);
        },
        // How long a test runs, in seconds, for its slider; the slider writes it back in seconds
        duration_secs: {
            get: function () {
                const parts = /^(\d+)\s*(s|m|h)?$/.exec(this.form.duration);
                if (parts === null) {
                    return 30;
                }
                return parseInt(parts[1], 10)*({s: 1, m: 60, h: 3600}[parts[2] || 's']);
            },
            set: function (secs) {
                this.form.duration = `${secs}s`;
            },
        },
    },
    methods: {
        // The service's first address, as serviceman serves it; what a test without one asks
        address_of: function (name) {
            const service = this.state.services.find(v => v.name === name);
            if ((service === undefined) || (service.publish.hosts.length === 0)) {
                return null;
            }
            const text = service.publish.hosts[0];
            const at = text.indexOf('/');
            const host = (at === -1) ? text : text.slice(0, at);
            const path = (at === -1) ? '' : text.slice(at).replace(/\/+$/, '');
            const port = this.state.listen.port;
            return `http://${host}${(port === 80) ? '' : `:${port}`}${path}/`;
        },
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // A new test is named after its service, until somebody names it
        form_service_picked: function () {
            if (this.test === null) {
                this.form.name = name_free(this.form.service, this.state.load_tests || []);
            }
        },
        save: async function () {
            if (this.step_ok.ok === false) {
                this.note = this.step_ok.why;
                return;
            }
            const url = (this.test === null) ? '/api/v1/load-tests' : `/api/v1/load-tests/${encodeURIComponent(this.test.name)}`;
            this.busy = true;
            this.note = await this.call((this.test === null) ? 'POST' : 'PUT', url, this.form);
            this.busy = false;
            if (this.note === '') {
                this.$emit('saved', this.form.name);
            }
        },
    },
};

// What the form starts from: the test there is, or a new one of the first service, from a
// machine that is online
function form_from(test, state)
{
    if (test !== null) {
        return {name: test.name, service: test.service, url: test.url || '', remote: test.remote, vus: test.vus, duration: test.duration, p95_ms: test.p95_ms, errors_pct: test.errors_pct};
    }
    const service = (state.services.length === 0) ? '' : state.services[0].name;
    const online = state.remotes.find(v => v.phase === 'online') || state.remotes[0];
    return {name: name_free(service, state.load_tests || []), service, url: '', remote: (online === undefined) ? '' : online.name, vus: 10, duration: '30s', p95_ms: 500, errors_pct: 1};
}

// A name no test has: the service's, or with a number after it
function name_free(base, tests)
{
    const name = base.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    for (let i = 1; ; i++) {
        const candidate = (i === 1) ? name : `${name}-${i}`;
        if (tests.some(v => v.name === candidate) === false) {
            return candidate;
        }
    }
}

export default load_test_form;
