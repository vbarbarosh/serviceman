import CATEGORIES from './categories.js';
import data_table from './data_table.js';
import format_bytes from './format_bytes.js';
import format_ms_ago from './format_ms_ago.js';
import mount_form from './mount_form.js';
import mounts_write from './mounts_write.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import remote_title_of from './remote_title_of.js';
import state_folder_of from './state_folder_of.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

// A folder of one machine, mounted on another: `from` is where the folder is, `to` where it
// shows up, read-only or read-write. sshfs on `to` speaks SFTP over both machines' links,
// through serviceman, to the folder, which shows it and nothing outside it. No ssh, no key.
// The folder may be one of serviceman's own state dir, its data/.
//
// Emits: saved, each time the mounts are written, for the page to read how they stand now
const mounts_section = {
    template: `
<div class="forwards mounts">
    <page-head category="mounts" :count="mounts.length">
        <template #acts>
            <button type="button" class="primary" @click="click_new_mount"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New mount</button>
        </template>
        <template #how>
            <p>A folder of one machine, mounted on another: <code>laptop · ~/Pictures → vps1 · /mnt/photos</code>. The machine on the right mounts it with sshfs, which speaks to the folder straight through the agent of the machine on the left, over the tailnet; an agent too old for that, or one that cannot be reached that way, goes over both machines' links through serviceman instead. No ssh and no key. It sees that folder and nothing outside it, read-only or read-write as you pick. The folder may be serviceman's own state dir, <code>{{ state_folder }}/</code>. The machine that mounts needs the agent's root half (<code>sudo bin/install-root</code> in the agent's folder); sshfs is installed there when it is missing.</p>
        </template>
    </page-head>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="columns" :rows="mounts_shown" :rows_all="mounts" :total="mounts.length" row_key="label" :under="[]" :note="note" :note_bad="bad" :row_class="row_class" framed :foot="foot" :empty_icon="MOUNTS_ICON" empty_title="No mounts yet" empty="Mount a folder of one machine on another: serviceman's state on a server, read only, say.">
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Find a mount, a machine or a folder" aria-label="Find a mount by its name, its machines or its folders" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    <span v-if="(chip.dot !== null)" class="dot" :class="chip.dot"/>
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_mount"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New mount</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'label')" :icon="MOUNTS_ICON" :name="row.label" :line="wrong_text(row)" :tone="(bad_of(row) ? 'bad' : '')"/>
            <template v-else-if="(column.key === 'from')"><b>{{ from_place(row.from) }}</b> <code>{{ from_text(row.from) }}</code></template>
            <template v-else-if="(column.key === 'to')"><b>{{ title_of(row.to.remote) }}</b> <code>{{ row.to.path }}</code></template>
            <span v-else-if="(column.key === 'mode')" :class="(row.mode === 'rw' ? 'mount-rw' : 'muted')">{{ (row.mode === 'rw' ? 'read and write' : 'read only') }}</span>
            <span v-else-if="(column.key === 'through')" class="muted">{{ through_text(row) }}</span>
            <state-pill v-else-if="(column.key === 'now')" :tone="pill_of(row)" :text="word_of(row)"/>
        </template>
        <template #actions="{row, ask}">
            <button v-if="row.off" type="button" :disabled="busy" @click="turn(row, true)">Mount again</button>
            <button v-else type="button" title="Unmounted, its folder and its place kept for later" :disabled="busy" @click="turn(row, false)">Set aside</button>
            <button type="button" class="danger" :disabled="busy" @click="ask('Forget ' + row.label + '? It is unmounted; the folder and what is in it stay where they are.', 'Forget it', () => drop(row))">Forget it…</button>
        </template>
        <template #page="{row}">
            <mount-form :key="row.label" :mount="row" :state="state" @cancel="leave" @saved="saved"/>
        </template>
    </data-table>
    <under-page :at="['new']" name="New mount">
        <mount-form :state="state" @cancel="leave" @saved="made"/>
    </under-page>
</div>
`,
    components: {'data-table': data_table, 'mount-form': mount_form, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'under-page': under_page},
    props: ['state'],
    emits: ['saved'],
    data: function () {
        return {note: '', bad: false, busy: false, filter: '', show: 'all', MOUNTS_ICON: CATEGORIES.find(v => v.key === 'mounts').icon};
    },
    computed: {
        mounts: function () {
            return this.state.mounts || [];
        },
        // Its name over what is wrong, the folder, where it is mounted, its mode, through what,
        // its state; on a phone the folder and where it is mounted share a line
        columns: function () {
            return [
                {key: 'label', label: 'Name'},
                {key: 'from', label: 'From', fold: 6, clip: true},
                {key: 'to', label: 'To', fold: 5},
                {key: 'mode', label: 'Mode', fold: 4, phone: 'hide'},
                {key: 'through', label: 'Through', fold: 3, phone: 'hide'},
                {key: 'now', label: 'Status', phone: 'state'},
            ];
        },
        chips: function () {
            return [
                {value: 'all', label: 'All', dot: null, count: this.mounts.length},
                {value: 'on', label: 'Mounted', dot: 'running', count: this.mounts.filter(v => (this.dot_of(v) === 'running')).length},
                {value: 'bad', label: 'Needs you', dot: 'failed', count: this.mounts.filter(v => this.bad_of(v)).length},
            ];
        },
        // The mounts the chips and the find box leave
        mounts_shown: function () {
            const wanted = this.filter.toLowerCase();
            return this.mounts.filter(function (v) {
                if (((this.show === 'on') && ((this.dot_of(v) === 'running') === false)) || ((this.show === 'bad') && (this.bad_of(v) === false))) {
                    return false;
                }
                return (wanted === '') || `${v.label} ${this.from_place(v.from)} ${this.from_text(v.from)} ${this.title_of(v.to.remote)} ${v.to.path}`.toLowerCase().includes(wanted);
            }, this);
        },
        // The footer: how many, how many are mounted, how many are wrong
        foot: function () {
            const mounted = this.mounts.filter(v => this.dot_of(v) === 'running').length;
            const wrong = this.mounts.filter(v => this.bad_of(v)).length;
            const out = [{text: `${this.mounts.length} ${(this.mounts.length === 1) ? 'mount' : 'mounts'}`, tone: ''}, {text: `${mounted} mounted`, tone: ''}];
            if (wrong > 0) {
                out.push({text: `${wrong} ${(wrong === 1) ? 'needs' : 'need'} you`, tone: 'bad'});
            }
            return out;
        },
        machines: function () {
            return this.state.remotes;
        },
        state_folder: function () {
            return state_folder_of(this.state);
        },
    },
    methods: {
        word_of: function (item) {
            const words = {
                mounted: 'mounted',
                aside: 'set aside',
                away: `${this.title_of(item.to.remote)} offline`,
                old: 'agent too old',
                waiting: 'starting',
                unmounted: 'not mounted',
                busy: 'in use',
                not_empty: 'not empty',
                taken: 'path taken',
                cannot: 'cannot mount',
                error: 'failed',
            };
            return (words[item.state] === undefined) ? item.state : words[item.state];
        },
        dot_of: function (item) {
            if ((item.state === 'mounted') && (item.problem === null)) {
                return 'running';
            }
            if (['waiting', 'busy'].includes(item.state)) {
                return 'starting';
            }
            return (item.state === 'aside') ? '' : 'failed';
        },
        // A mount that is wrong is edged red; one set aside is struck through
        row_class: function (item) {
            return (this.bad_of(item) ? ['dt-bad'] : []).concat(item.off ? ['off'] : []);
        },
        pill_of: function (item) {
            if (this.bad_of(item)) {
                return 'bad';
            }
            return {running: 'run', starting: 'busy'}[this.dot_of(item)] || 'idle';
        },
        bad_of: function (item) {
            if (['aside', 'waiting'].includes(item.state)) {
                return false;
            }
            return (item.state !== 'mounted') || (item.problem !== null);
        },
        // What stands in its way now, else the last failure of its stream, else nothing
        wrong_text: function (item) {
            if ((item.problem !== null) && (item.off === false)) {
                return item.problem;
            }
            return (item.error === null) ? '' : `last failure ${format_ms_ago(this.state.now - item.error_at)}: ${item.error}`;
        },
        through_text: function (item) {
            if (item.total === 0) {
                return 'nothing yet';
            }
            return `${item.open} open · ↑ ${format_bytes(item.bytes_sent)} ↓ ${format_bytes(item.bytes_back)}`;
        },
        title_of: function (name) {
            return remote_title_of(this.machines, name);
        },
        from_place: function (from) {
            return from.here ? 'this host' : this.title_of(from.remote);
        },
        from_text: function (from) {
            if (from.here) {
                return (from.path === '.') ? `${this.state_folder}/` : `${this.state_folder}/${from.path}`;
            }
            return from.path;
        },
        click_new_mount: function () {
            page_under.open(['new'], 'New mount');
        },
        leave: function () {
            page_under.leave();
        },
        made: function () {
            page_under.leave();
            this.$emit('saved');
        },
        // One changed on its own page, which goes on under the label it has now
        saved: function (label) {
            page_under.rename(label);
            this.$emit('saved');
        },
        // Set aside: unmounted on its machine, and put back later without retyping it
        turn: async function (item, on) {
            await this.mounts_write(function (mounts) {
                const found = mounts.find(v => v.label === item.label);
                if (found === undefined) {
                    return;
                }
                if (on) {
                    delete found.off;
                }
                else {
                    found.off = true;
                }
            });
        },
        drop: async function (item) {
            await this.mounts_write(function (mounts) {
                const at = mounts.findIndex(v => v.label === item.label);
                if (at !== -1) {
                    mounts.splice(at, 1);
                }
            });
        },
        mounts_write: async function (change) {
            this.busy = true;
            this.note = '';
            const problem = await mounts_write(change);
            this.busy = false;
            this.bad = (problem !== null);
            this.note = (problem === null) ? '' : problem;
            this.$emit('saved');
        },
    },
};

export default mounts_section;
