import clock_of from './clock_of.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import format_ms from './format_ms.js';
import machine_icon_of from './machine_icon_of.js';
import machine_is_new from './machine_is_new.js';
import moment_of from './moment_of.js';
import name_cell from './name_cell.js';
import overview_tile from './overview_tile.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import restart_page from './restart_page.js';
import restart_said from './restart_said.js';
import service_kind from './service_kind.js';
import state_pill from './state_pill.js';

// The columns a table card shows of each kind, as drawn; a machine's other checks are on its
// row's page, and a kind not named here shows every check it has
const SHOWN = {machines: ['Link', 'Agent', 'Disk'], services: ['State', 'Answers']};

// How a column is headed when its check's own label is not the drawn one
const HEADS = {Disk: 'Room', Link: 'Status', State: 'Status'};

// The columns a state pill says, not a word: how a machine is linked, how a service stands
const PILLS = ['Link', 'State', 'Status'];

// What a table's foot counts, one of it and more; Lines per machine counts its machines
const COUNTED = {machines: ['remote', 'remotes'], services: ['service', 'services'], lines: ['machine', 'machines'], forwards: ['forward', 'forwards']};

// The tabs of a machine's page a problem is mended on, as that page calls them
const TAB_NAMES = {configure: 'Configure', docker: 'Docker', logs: 'Logs', vulnerabilities: 'Vulnerabilities'};

// The tone of each state, as a pill draws it
const TONES = {ok: 'run', warn: 'busy', bad: 'bad', none: 'idle'};

// How everything is: what is wrong first, as cards that say why and what mends it, then a table
// per kind of thing, a row per thing and a column per check. A click on a row opens its page,
// /health/machines/<name>: every check it has and what stands behind each. Nothing here is
// changed by hand, it follows the checks.
const health_pane = {
    template: `
<article id="detail" class="list health">
    <page-head category="health">
        <template #state><span v-if="(summary.text !== '')" class="page-head-count" :class="summary.state">{{ summary.text }}</span></template>
        <template #acts>
            <span class="page-head-when" :title="checked_title"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>{{ checked_text }}</span>
            <button type="button" :disabled="checking" @click="check_now"><span v-if="checking" class="spin"/><svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg>{{ checking ? 'Checking…' : 'Check now' }}</button>
        </template>
    </page-head>
    <p v-if="(refused !== '')" class="alert">{{ refused }}</p>
    <!-- How each kind stands, at a glance: how many are well of how many, and the way to what is not -->
    <div v-if="(health !== null)" class="ov-tiles health-tiles">
        <overview-tile v-for="tile of tiles" :key="tile.label" :icon="tile.icon" :label="tile.label" :value="null" :note="tile.note" :tone="((tile.wrong === '') ? '' : 'bad')" :go="((tile.wrong === '') ? null : (tile.wrong + '\u00a0→'))" @tab="tile_open(tile)">{{ tile.well }}<small>/ {{ tile.all }}</small></overview-tile>
    </div>
    <!-- What is wrong, a card each: what, where, for how long, why, and the way to mend it -->
    <section v-for="item of problems" :key="item.key" class="card problem" :class="((item.level === 'warn') ? 'problem-warn' : '')">
        <svg class="problem-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/></svg>
        <div class="problem-body">
            <div class="problem-head">
                <b class="problem-subject">{{ item.subject }}</b>
                <button v-if="(item.remote !== null)" type="button" class="st-pill bad problem-where" :title="('The page of ' + item.remote)" @click="$emit('remote', item.remote)"><i aria-hidden="true"/><span>{{ item.remote }}</span></button>
                <button v-if="(item.service !== null)" type="button" class="st-pill bad problem-where" :title="('The page of ' + item.service)" @click="$emit('select', item.service)"><i aria-hidden="true"/><span>{{ item.service }}</span></button>
                <span class="muted problem-since" :title="when(item.since)">for {{ format_ms(Math.max(0, state.now - item.since)) }}</span>
            </div>
            <p class="problem-cause">{{ item.cause }}</p>
            <p class="problem-fix">
                <span v-if="restart_underway(item)" class="problem-restart"><span class="spin"/><b>{{ restart_line(item).text }}</b></span>
                <template v-else>{{ item.fix }}{{ ' ' }}</template>
                <!-- A restart mends it: the button opens the page that says first what goes down -->
                <button v-if="((item.mend === 'restart') && (restart_underway(item) === false))" type="button" class="primary problem-act" :disabled="(restart_busy !== null)" :title="((restart_busy === null) ? '' : (restart_busy + ' is restarting: one machine at a time'))" @click="click_restart(item.remote)">Restart {{ item.remote }}…</button>
                <button v-if="(open_text(item) !== null)" type="button" class="link" @click="click_open(item)">Open {{ open_text(item) }} →</button>
            </p>
            <p v-if="((item.mend === 'restart') && (restart_line(item) !== null) && (restart_underway(item) === false))" class="problem-link"><span :class="restart_line(item).tone">{{ restart_line(item).text }}</span></p>
            <p v-if="(item.link !== null)" class="problem-link"><a :href="item.link.href" target="_blank" rel="noopener">{{ item.link.text }} ↗</a></p>
        </div>
    </section>
    <restart-page v-if="(restart_of !== null)" :key="restart_of" :at="['restart', restart_of]" :remote="restart_of" :why="restart_why" :now="state.now"/>
    <!-- Each kind as a table card, Machines and Services side by side; a row's page has every check -->
    <div class="health-tables">
        <div v-for="(stack, i) of stacks" :key="i" class="health-stack">
            <data-table v-for="area of stack" :id="('health-' + area.key)" :key="area.key" framed :style="{order: areas.indexOf(area)}" :title="area.title" :columns="columns_of(area)" :rows="rows_of(area)" :row_key="row_key" :row_class="row_class" :under="[area.key]" :name_of="(row => row.name)" :says_of="(row => says_of(area.key, row))" :acts="(row => ((row.service !== null) || (row.remote !== null)))" :limit="((area.key === 'services') ? 5 : null)" :foot="foot_of(area)" :empty="empty_text(area.key)">
                <template #cell="{row, column, more}">
                    <name-cell v-if="(column.key === 'name')" :icon="icon_of(area.key, row)" :name="row.name" :line="line_of(area.key, row)" :tone="((row.state === 'bad') ? 'bad' : '')"/>
                    <template v-else>
                        <span v-if="(checks_in(row, column.key).length === 0)" class="muted dt-none">—</span>
                        <div v-for="check of checks_in(row, column.key)" :key="check.key" class="health-check" :title="((more || (check.detail === null)) ? '' : check.detail)">
                            <state-pill v-if="pill_of(column.key)" :tone="tone_of(check.state)" :text="check.text"/>
                            <button v-else-if="(check.key === 'security')" type="button" class="link" :class="check.state" title="The Security page" @click="$emit('security')">{{ check.text }}</button>
                            <span v-else :class="check.state">{{ check.text }}</span>
                            <span v-if="(more && (check.detail !== null) && (pill_of(column.key) === false))" class="dt-detail">{{ check.detail }}</span>
                        </div>
                    </template>
                </template>
                <template #details="{row}">
                    <div v-for="check of rest_of(area.key, row)" :key="check.key">
                        <dt>{{ check.label }}</dt>
                        <dd class="health-check"><span :class="check.state">{{ check.text }}</span><span v-if="(check.detail !== null)" class="dt-detail">{{ check.detail }}</span></dd>
                    </div>
                </template>
                <template #actions="{row}">
                    <button v-if="(row.service !== null)" type="button" @click="$emit('select', row.service)">The service's page</button>
                    <button v-else type="button" @click="$emit('remote', row.remote)">The machine's page</button>
                </template>
            </data-table>
        </div>
    </div>
</article>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'overview-tile': overview_tile, 'page-head': page_head, 'restart-page': restart_page, 'state-pill': state_pill},
    // tally: how many are wrong, as Home says it beside Health: {state, text} (health_tally_of)
    props: ['state', 'tally'],
    emits: ['remote', 'security', 'select', 'tab'],
    data: function () {
        // refused: why Check now was not done, or ''
        return {checking: false, refused: ''};
    },
    computed: {
        problems: function () {
            return (this.state.problems === undefined) ? [] : this.state.problems;
        },
        // The machine whose restart is asked about, /health/restart/<name>, or null
        restart_of: function () {
            return ((page_under.at.length === 2) && (page_under.at[0] === 'restart')) ? page_under.at[1] : null;
        },
        // What a restart of it mends, or null while nothing here wants one
        restart_why: function () {
            const found = this.problems.find(v => (v.mend === 'restart') && (v.remote === this.restart_of));
            return (found === undefined) ? null : found.cause;
        },
        // The machine whose restart is under way, by name, or null: the others wait for it
        restart_busy: function () {
            const found = (this.state.remotes || []).find(v => restart_said.underway(v.restart));
            return (found === undefined) ? null : found.name;
        },
        health: function () {
            return (this.state.health === undefined) ? null : this.state.health;
        },
        areas: function () {
            return (this.health === null) ? [] : this.health.areas;
        },
        // The tables' two stacks, every other one in each; a narrow page lays them out as one, in
        // the order of areas
        stacks: function () {
            return [this.areas.filter((v, i) => (i % 2 === 0)), this.areas.filter((v, i) => (i % 2 === 1))];
        },
        // The four tiles, as drawn: machines linked, services that answer, machines whose lines
        // reach Logline, forwards that listen; how many are well of how many, and either that all
        // are, but for those only named so far, or what is wrong, in its table's words, and where
        // that leads: one machine to its page, more to their table under it
        tiles: function () {
            const machines = this.rows_in('machines');
            const services = this.rows_in('services');
            const lines = this.rows_in('lines');
            const forwards = this.rows_in('forwards');
            const fresh = machines.filter(v => this.is_new(v));
            const away = machines.filter(v => (this.is_new(v) === false) && v.checks.some(vv => (vv.key === 'link') && (vv.state !== 'ok')));
            const sending = lines.filter(v => v.state === 'ok');
            const logline_on = this.rows_in('logline').some(v => v.checks.some(vv => (vv.key === 'store') && (vv.state !== 'none')));
            const linked = {icon: 'monitor', label: 'Remotes', well: machines.length - away.length - fresh.length, all: machines.length, note: (machines.length === 0) ? 'none yet' : 'all linked', wrong: '', leads: null};
            if (fresh.length > 0) {
                linked.note = `${(fresh.length === 1) ? fresh[0].name : fresh.length} not connected yet`;
            }
            if (away.length === 1) {
                Object.assign(linked, {note: '', wrong: `${away[0].name} offline`, leads: {remote: away[0].remote}});
            }
            if (away.length > 1) {
                Object.assign(linked, {note: '', wrong: `${away.length} offline`, leads: {table: 'machines'}});
            }
            return [
                linked,
                Object.assign({icon: 'layers', label: 'Services'}, tile_of('services', services, (services.length === 0) ? 'none yet' : 'all answer')),
                {icon: 'file', label: 'Logs', well: sending.length, all: machines.length, note: logline_on ? 'machines send to Logline' : 'Logline is not set up', wrong: '', leads: null},
                Object.assign({icon: 'arrow', label: 'Forwards'}, tile_of('forwards', forwards, (forwards.length === 0) ? 'none set up' : 'all listen')),
            ];
        },
        // How many are wrong, in the word Home says beside Health and the red bar over every page.
        // All well is green here, and nothing set up yet is said
        summary: function () {
            if ((this.health === null) || (this.tally.state !== 'muted')) {
                return this.tally;
            }
            // Nothing set up: no machine, service or forward; Logline alone may say it is not
            if (this.health.areas.every(v => (v.key === 'logline') || (v.rows.length === 0))) {
                return {state: 'muted', text: 'Nothing set up yet'};
            }
            return {state: 'run', text: 'all well'};
        },
        checked_text: function () {
            if ((this.health === null) || (this.health.checked_at === null)) {
                return 'first look in a few seconds';
            }
            return `checked ${format_ms(Math.max(0, this.state.now - this.health.checked_at))} ago`;
        },
        checked_title: function () {
            return ((this.health === null) || (this.health.checked_at === null)) ? '' : moment_of(this.health.checked_at);
        },
    },
    methods: {
        format_ms,
        // The rows of one kind, none when it is not there
        rows_in: function (key) {
            const found = this.areas.find(v => v.key === key);
            return (found === undefined) ? [] : found.rows;
        },
        // Whether a row of the machines is of one only named so far
        is_new: function (row) {
            const found = (this.state.remotes || []).find(v => v.name === row.remote);
            return (found !== undefined) && machine_is_new(found);
        },
        when: function (ms) {
            return `since ${moment_of(ms)}`;
        },
        click_restart: function (remote) {
            page_under.open(['restart', remote], `Restart ${remote}`);
        },
        // What the page a problem is mended on is called: its service, the container it is about, a
        // tab of its machine, the machine; null where there is none to open
        open_text: function (item) {
            if (item.service !== null) {
                return item.service;
            }
            if (item.tab === null) {
                return item.remote;
            }
            return (item.container === null) ? TAB_NAMES[item.tab] : item.container;
        },
        click_open: function (item) {
            if (item.service !== null) {
                this.$emit('select', item.service);
            }
            else if (item.tab !== null) {
                this.$emit('tab', {remote: item.remote, tab: item.tab, container: item.container});
            }
            else {
                this.$emit('remote', item.remote);
            }
        },
        // Check now: the look of each minute, at once; the status the page polls shows it
        check_now: async function () {
            this.checking = true;
            this.refused = '';
            try {
                await control_call('/api/v1/health/check', 'POST');
            }
            catch (error) {
                // The next minute's look comes all the same
                this.refused = `Check now: ${error.message}`;
            }
            finally {
                this.checking = false;
            }
        },
        // What a tile says is wrong: the one machine's page, or the table where they come first
        tile_open: function (tile) {
            if (tile.leads.remote !== undefined) {
                this.$emit('remote', tile.leads.remote);
                return;
            }
            document.getElementById(`health-${tile.leads.table}`).scrollIntoView({block: 'start'});
        },
        // A kind's rows in the order a table card shows them: what is wrong first, then what to
        // look at, then the rest as they come
        rows_of: function (area) {
            const rank = {bad: 0, warn: 1, none: 2, ok: 3};
            return area.rows.map((v, i) => ({row: v, i})).sort((a, b) => ((rank[a.row.state] - rank[b.row.state]) || (a.i - b.i))).map(v => v.row);
        },
        // A row's step in its page's address: the key without the kind it begins with, the table's
        // own (machines/vps1, not machines/remote:vps1)
        row_key: function (row) {
            return row.key.replace(/^[a-z]+:/, '');
        },
        // A row that is wrong, or to look at, has its edge
        row_class: function (row) {
            return {bad: 'dt-bad', warn: 'dt-warn'}[row.state] || '';
        },
        // A kind's footer: how many there are, and how many of them are wrong
        foot_of: function (area) {
            const bad = area.rows.filter(v => v.state === 'bad').length;
            const warn = area.rows.filter(v => v.state === 'warn').length;
            const [one, many] = COUNTED[area.key] || [area.title.toLowerCase(), area.title.toLowerCase()];
            const counts = [{text: `${area.rows.length} ${(area.rows.length === 1) ? one : many}`, tone: ''}];
            if (bad > 0) {
                counts.push({text: `${bad} not working`, tone: 'bad'});
            }
            if (warn > 0) {
                counts.push({text: `${warn} to look at`, tone: 'warn'});
            }
            // One Logline, or none at all: nothing to count
            return ((area.rows.length === 0) || (area.key === 'logline')) ? null : counts;
        },
        // The checks of a row its table card does not show: they are said on its page
        rest_of: function (key, row) {
            const shown = SHOWN[key];
            return (shown === undefined) ? [] : row.checks.filter(v => shown.includes(v.label) === false);
        },
        // A row's icon in its tile: a machine's drawing, a service's kind, a forward's arrow
        icon_of: function (key, row) {
            if ((key === 'services') && (row.service !== null)) {
                const found = this.state.services.find(v => v.name === row.service);
                return (found === undefined) ? '' : service_kind(found).icon;
            }
            if (key === 'forwards') {
                return '<path d="M4 12h16M14 6l6 6-6 6"/>';
            }
            if (key === 'logline') {
                return '<path d="M4 6h16M4 12h10M4 18h13"/>';
            }
            return machine_icon_of(this.state, row.remote);
        },
        // A problem's machine's restart, as its card says it, or null
        restart_line: function (item) {
            const found = (item.remote === null) ? undefined : (this.state.remotes || []).find(v => v.name === item.remote);
            return (found === undefined) ? null : restart_said(found.restart, this.state.now);
        },
        restart_underway: function (item) {
            const line = this.restart_line(item);
            return (line !== null) && line.underway;
        },
        // The line under a row's name: since when a machine is not linked, and nothing else
        line_of: function (key, row) {
            if ((key !== 'machines') || (row.remote === null)) {
                return '';
            }
            const found = this.state.remotes.find(v => v.name === row.remote);
            if (found === undefined) {
                return '';
            }
            // The row's name is the machine's title already: the line is for a machine away alone
            if ((row.state === 'bad') && (found.phase !== 'online') && (found.left_at !== null) && (found.left_at !== undefined)) {
                return `not linked since ${clock_of(found.left_at)}`;
            }
            return '';
        },
        // The line under its name on its page: what stands behind its status as well
        says_of: function (key, row) {
            const status = row.checks.find(v => this.pill_of(v.label) && (v.detail !== null));
            const text = [this.line_of(key, row), (status === undefined) ? '' : status.detail].filter(v => v !== '').join(' · ');
            if (text === '') {
                return {text: (row.state === 'ok') ? 'Every check of it is well.' : 'What its checks say, one by one.', tone: ''};
            }
            return {text, tone: (row.state === 'bad') ? 'bad' : ''};
        },
        pill_of: function (label) {
            return PILLS.includes(label);
        },
        tone_of: function (state) {
            return TONES[state];
        },
        empty_text: function (key) {
            if (key === 'machines') {
                return 'No machines yet: a machine shows here once its agent dials in.';
            }
            if (key === 'services') {
                return 'No services set up.';
            }
            if (key === 'forwards') {
                return 'No forwards set up.';
            }
            if (key === 'lines') {
                return 'No machine sends its lines to Logline.';
            }
            return 'Nothing to look at.';
        },
        name_head: function (key) {
            return {machines: 'Remote', services: 'Service', logline: 'Logline', lines: 'Remote', forwards: 'Forward'}[key] || '';
        },
        // The area's columns: the thing's name, then every check's label in the order the rows
        // first name them; the last folds first on a narrow screen
        columns_of: function (area) {
            const labels = [];
            for (const row of area.rows) {
                for (const check of row.checks) {
                    if (labels.includes(check.label) === false) {
                        labels.push(check.label);
                    }
                }
            }
            const shown = (SHOWN[area.key] === undefined) ? labels : SHOWN[area.key].filter(v => labels.includes(v));
            return [{key: 'name', label: this.name_head(area.key), wraps: true}].concat(shown.map((v, index) => ({key: v, label: (HEADS[v] === undefined) ? v : HEADS[v], fold: (PILLS.includes(v) ? null : (shown.length - index)), phone: (PILLS.includes(v) ? 'state' : 'line')})));
        },
        checks_in: function (row, label) {
            return row.checks.filter(v => v.label === label);
        },
    },
};

// A tile of things that are well or not: how many are, or how many are not and their table
function tile_of(table, rows, well_said)
{
    const bad = rows.filter(v => v.state === 'bad').length;
    const out = {well: rows.length - bad, all: rows.length, note: well_said, wrong: '', leads: null};
    if (bad > 0) {
        Object.assign(out, {note: '', wrong: `${bad} not working`, leads: {table}});
    }
    return out;
}

export default health_pane;
