import CATEGORIES from './categories.js';
import data_table from './data_table.js';
import machine_card from './machine_card.js';
import machine_tile from './machine_tile.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import state_pill from './state_pill.js';
import step_frame from './step_frame.js';

// How often an open pane asks how the mounts stand: a mount on its way lands within seconds
const REFRESH_MS = 5000;
// What each state of a mount is called, and its dot
const STATES = {
    mounted: {label: 'mounted', dot: 'running'},
    telling: {label: 'on its way', dot: 'starting'},
    waiting: {label: 'waiting', dot: ''},
    busy: {label: 'in use', dot: 'stopping'},
    unmounted: {label: 'not mounted', dot: ''},
    not_empty: {label: 'not empty', dot: 'failed'},
    taken: {label: 'path taken', dot: 'failed'},
    cannot: {label: 'cannot mount', dot: 'failed'},
    gone: {label: 'no such machine', dot: 'failed'},
    error: {label: 'failed', dot: 'failed'},
};

// Shared folders: one folder, the same on every machine that mounts it, at a path of that
// machine's own, read-write or read-only. Their home is one VPS, where Redis keeps the names and
// Garage the bytes; each machine mounts them with juicefs, through its root half, and encrypts
// the bytes before they leave it. A change shows at once, marked on its way, until the machine
// says how it stands.
const shared_folders_pane = {
    template: `
<article id="detail" class="list shared-folders">
    <!-- A new folder, step by step: its name, the first machine it is mounted on and where, Check -->
    <step-frame v-if="(folder_form !== null)" title="New shared folder" :steps="folder_steps" :step="step" :mode="mode" :can_next="folder_ok.ok" :next_title="folder_ok.why" :busy="busy" create_label="Create folder" @step="folder_step_go" @mode="mode = $event" @cancel="folder_form = null" @create="folder_create">
        <template #name>
            <div class="sf-field">
                <label for="sf-new-name">Name</label>
                <input id="sf-new-name" ref="folder_name" v-model.trim="folder_form.name" class="sf-mono" placeholder="media" spellcheck="false">
                <p class="sf-hint">small letters, digits and hyphens</p>
            </div>
        </template>
        <template #where>
            <div class="machine-cards" role="radiogroup" aria-label="The first machine it is mounted on">
                <machine-tile v-for="item of folder_machines" :key="item.value" :item="item" :on="(item.value === folder_form.remote)" :disabled="item.disabled" :title="item.why" @click="folder_form.remote = item.value"/>
                <button type="button" role="radio" class="machine-card" :class="{on: (folder_form.remote === '')}" :aria-checked="(folder_form.remote === '')" @click="folder_form.remote = ''">
                    <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg></span>
                    <b>Not mounted yet</b><span class="muted">mount it later, on its row</span>
                </button>
            </div>
            <template v-if="(folder_form.remote !== '')">
                <div class="sf-field">
                    <label for="sf-new-path">Its folder on {{ folder_form.remote }}</label>
                    <input id="sf-new-path" v-model.trim="folder_form.path" class="sf-mono" placeholder="/srv/media" spellcheck="false">
                    <p class="sf-hint">a path that holds files is refused: the folder would hide them</p>
                </div>
                <div class="sf-inline">
                    <b>On {{ folder_form.remote }} it is</b>
                    <span class="seg" role="radiogroup" aria-label="Mode">
                        <button type="button" role="radio" :class="{on: (folder_form.mode === 'rw')}" :aria-checked="(folder_form.mode === 'rw')" @click="folder_form.mode = 'rw'">read and write</button>
                        <button type="button" role="radio" :class="{on: (folder_form.mode === 'ro')}" :aria-checked="(folder_form.mode === 'ro')" @click="folder_form.mode = 'ro'">read only</button>
                    </span>
                </div>
            </template>
        </template>
        <template #check>
            <div class="check-rows">
                <div class="check-row"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span class="cr-text"><span class="mono">{{ folder_form.name }}</span><span class="muted">kept encrypted in the home, on {{ home_title }}</span></span><button type="button" class="link" @click="step = 0">Change</button></div>
                <div class="check-row"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/></svg><span class="cr-text"><span>{{ (folder_form.remote === '') ? 'Not mounted yet' : ('Mounted on ' + folder_form.remote) }}</span><span v-if="(folder_form.remote !== '')" class="muted">{{ folder_form.path || '…' }}, {{ (folder_form.mode === 'rw') ? 'read and write' : 'read only' }}</span></span><button type="button" class="link" @click="step = 1">Change</button></div>
            </div>
        </template>
        <template #summary>
            <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span class="mono">{{ folder_form.name || 'no name yet' }}</span></p>
            <p class="sum-line"><span>kept encrypted in the home, on {{ home_title }}</span></p>
            <p class="sum-line"><span>{{ folder_where_text }}</span></p>
        </template>
        <template #note>
            <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
        </template>
    </step-frame>
    <template v-else>
    <page-head category="shared-folders" :count="folders_count">
        <template #acts>
            <button type="button" class="primary" :disabled="((home_ready === false) || (folder_form !== null))" :title="(home_ready ? '' : 'A shared folder needs its home first: set it up below')" @click="folder_form_begin"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New shared folder</button>
        </template>
        <template #how>
            <p>A folder that is the same on every machine that mounts it, each at a path of its own, read-write or read-only. The files are encrypted on each machine before they leave it; their names stay in Redis on the home.</p>
        </template>
    </page-head>
    <!-- With no home yet, a band of its own over the empty list: what a home is, and the pick
         that sets one up -->
    <div class="card sf-card sf-home" :class="{'sf-home-first': ((view !== null) && (home === null))}">
        <template v-if="(view === null)">
            <p class="muted"><span v-if="(load_error === '')" class="spin"/>{{ (load_error === '') ? 'reading…' : load_error }}</p>
        </template>
        <template v-else-if="((home === null) || (home.phase === 'failed'))">
            <template v-if="(home === null)">
                <h3><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg>Shared folders need a home first</h3>
                <p>One of your VPSes: Redis keeps the names there and Garage keeps the bytes, both in docker, reached over the tailnet.</p>
            </template>
            <p v-else class="bad">Setting up the home on {{ home.title }} failed: {{ home.error }}</p>
            <div class="row-of sf-pick">
                <select v-model="home_pick" aria-label="The machine to be the home">
                    <option v-for="item of home_options" :key="item.value" :value="item.value" :disabled="item.disabled">{{ item.label }}</option>
                </select>
                <button type="button" class="primary" :disabled="((home_pick === '') || busy)" @click="home_set">{{ (home === null) ? 'Set up the home' : 'Try again' }}</button>
            </div>
            <p v-if="(home_options.every(v => v.disabled))" class="muted">No machine can be the home yet: it needs to be online, with docker, the agent's root half and a tailnet address.</p>
        </template>
        <template v-else-if="(home.phase === 'setting_up')">
            <div class="row-of svc-state">
                <span class="pill starting">setting up on {{ home.title }}</span>
                <span class="muted">pulling Redis and Garage, starting them, making the encrypted volume; a few minutes the first time</span>
            </div>
        </template>
        <dl v-else class="facts">
            <div>
                <dt>Home</dt>
                <dd class="row-of">
                    <span class="dot" :class="(home.online ? 'running' : 'failed')"/>
                    <button type="button" class="link" @click="$emit('remote', home.remote)">{{ home.title }}</button>
                    <span class="muted">{{ home.online ? '' : 'offline: folders stay mounted, but nothing new can be made' }}</span>
                </dd>
            </div>
            <div>
                <dt>Reached at</dt>
                <dd><code>{{ home.address }}</code><span class="muted"> · Redis :{{ home.redis_port }} · Garage :{{ home.s3_port }} · the tailnet only</span></dd>
            </div>
            <div>
                <dt>Encrypted</dt>
                <dd>the bytes, AES-256-GCM, on each machine before they leave it</dd>
            </div>
        </dl>
    </div>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <template v-for="folder of folders" :key="('forms-' + folder.name)">
        <div v-if="((delete_form !== null) && (delete_form.folder === folder.name))" class="card sf-card sf-delete">
            <p>Deleting <b>{{ folder.name }}</b> deletes every file in it. juicefs keeps them in its trash for a day, and then they are gone. Type its name to go on:</p>
            <div class="row-of sf-form">
                <input ref="delete_name" v-model.trim="delete_form.typed" :placeholder="folder.name" spellcheck="false" aria-label="The folder's name, typed again" @keydown.enter="folder_delete">
                <button type="button" class="danger" :disabled="((delete_form.typed !== folder.name) || busy)" @click="folder_delete">Delete {{ folder.name }}</button>
                <button type="button" :disabled="busy" @click="delete_form = null">Cancel</button>
            </div>
        </div>
        <div v-if="((mount_form !== null) && (mount_form.folder === folder.name))" class="card sf-card">
            <div class="row-of sf-form">
                <select v-model="mount_form.remote" :disabled="(mount_form.original !== null)" aria-label="The machine">
                    <option v-for="item of mount_options(folder)" :key="item.value" :value="item.value" :disabled="item.disabled">{{ item.label }}</option>
                </select>
                <input v-model.trim="mount_form.path" class="sf-path" placeholder="/srv/media" spellcheck="false" aria-label="The path on that machine" @keydown.enter="mount_save">
                <span class="sf-modes" role="group" aria-label="Mode">
                    <button type="button" class="chip" :class="{on: (mount_form.mode === 'rw')}" @click="mount_form.mode = 'rw'">read-write</button>
                    <button type="button" class="chip" :class="{on: (mount_form.mode === 'ro')}" @click="mount_form.mode = 'ro'">read-only</button>
                </span>
                <button type="button" class="primary" :disabled="((mount_form.remote === '') || (mount_form.path === '') || busy)" @click="mount_save">{{ (mount_form.original === null) ? 'Mount' : 'Save' }}</button>
                <button type="button" :disabled="busy" @click="mount_form = null">Cancel</button>
            </div>
            <p class="muted">A path that holds files is refused: the folder mounted there would hide them.</p>
        </div>
    </template>
    <data-table v-if="(home_ready || ((view !== null) && (home === null)))" :columns="folder_columns" :rows="folders" row_key="name" :row_class="folder_class" framed :foot="folder_foot" :empty_icon="SHARED_ICON" empty_title="No shared folders yet" :empty="(home_ready ? 'A shared folder is the same on every machine that mounts it, each at a path of its own.' : 'Once the home is set up, a shared folder is the same on every machine that mounts it, each at a path of its own.')">
        <template v-if="home_ready" #empty_act><button type="button" class="primary" :disabled="(folder_form !== null)" @click="folder_form_begin"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New shared folder</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'name')" :icon="SHARED_ICON" :name="row.name" :line="folder_line(row)" :tone="folder_tone(row)"/>
            <span v-else-if="(column.key === 'mounts')" class="sf-mounted"><template v-for="(mount, index) of row.mounts" :key="mount.remote"><template v-if="(index > 0)"> · </template><b>{{ mount.title }}</b> <span class="muted">{{ (mount.mode === 'rw') ? 'rw' : 'ro' }}</span></template><span v-if="(row.mounts.length === 0)" class="muted">on no machine</span></span>
            <state-pill v-else-if="(column.key === 'state')" :tone="folder_pill(row).tone" :text="folder_pill(row).text"/>
        </template>
        <!-- Each machine it is mounted on, in the folder's window: its path, its mode, how it
             stands and why, changed or unmounted there -->
        <template #details="{row: folder}">
            <template v-for="mount of folder.mounts" :key="mount.remote">
                <dt><button type="button" class="link" @click="$emit('remote', mount.remote)">{{ mount.title }}</button></dt>
                <dd>
                    <code>{{ mount.path }}</code> · {{ (mount.mode === 'rw') ? 'read-write' : 'read-only' }} ·
                    <span class="dt-state"><span class="dot" :class="state_of(mount).dot"/><span :class="{bad: (state_of(mount).dot === 'failed')}"><span v-if="(mount.leaving === true)" class="spin"/>{{ state_label(mount) }}</span></span>
                    <p v-if="(why_of(mount) !== '')" class="sf-why" :class="((state_of(mount).dot === 'failed') ? 'sf-why-bad' : 'muted')">{{ why_of(mount) }}</p>
                    <span class="row-of sf-mount-acts">
                        <button type="button" :disabled="((mount_form !== null) || (mount.pending === true))" @click="mount_form_begin(folder, mount)">Change</button>
                        <button type="button" :disabled="(mount.pending === true)" @click="mount_remove(folder, mount)">Unmount</button>
                    </span>
                </dd>
            </template>
        </template>
        <template #actions="{row: folder}">
            <button type="button" :disabled="((mount_form !== null) || (machines_free(folder).length === 0))" :title="((machines_free(folder).length === 0) ? 'mounted on every machine already' : '')" @click="mount_form_begin(folder, null)">Mount on a machine…</button>
            <button type="button" :disabled="(folder.mounts.length > 0)" :title="((folder.mounts.length > 0) ? 'unmount it everywhere first' : '')" @click="delete_begin(folder)">Delete…</button>
        </template>
    </data-table>
    </template>
</article>
`,
    components: {'data-table': data_table, 'machine-tile': machine_tile, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'step-frame': step_frame},
    props: ['state'],
    emits: ['changed', 'form', 'remote'],
    data: function () {
        return {
            SHARED_ICON: CATEGORIES.find(v => v.key === 'shared-folders').icon,
            view: null,
            load_error: '',
            home_pick: '',
            folder_form: null,
            step: 0,
            mode: 'steps',
            mount_form: null,
            delete_form: null,
            // Changes sent and not answered yet, by folder and machine: shown at once, marked
            // on their way, until the answer replaces them
            pending: {},
            busy: false,
            note: '',
            bad: false,
            timer: null,
        };
    },
    computed: {
        // The form open, as the crumbs name it after the category; '' when none is
        form_crumb: function () {
            return (this.folder_form === null) ? '' : 'New shared folder';
        },
        folder_steps: function () {
            return [
                {key: 'name', name: 'Name', question: 'What is it called?', says: `Its files are kept encrypted in the home, on ${this.home_title}.`, answer: this.folder_form.name},
                {key: 'where', name: 'Where it lives', question: 'Which machine has it first?', says: 'Every machine that mounts it sees the same folder.', answer: (this.folder_form.remote === '') ? 'not mounted yet' : this.folder_form.remote},
                {key: 'check', name: 'Check', question: 'Check, then create', says: '', answer: ''},
            ];
        },
        folder_ok: function () {
            const key = (this.mode === 'page') ? 'all' : this.folder_steps[Math.min(this.step, 2)].key;
            if (((key === 'name') || (key === 'all')) && (/^[a-z0-9][a-z0-9-]*$/.test(this.folder_form.name) === false)) {
                return {ok: false, why: 'A name of small letters, digits and hyphens first'};
            }
            if (((key === 'where') || (key === 'all')) && (this.folder_form.remote !== '') && (this.folder_form.path === '')) {
                return {ok: false, why: 'Its folder on that machine first'};
            }
            return {ok: true, why: ''};
        },
        // The machines it can be mounted on first, each said with how it stands
        folder_machines: function () {
            const machines = (this.view === null) ? [] : this.view.machines;
            const remotes = ((this.state === undefined) || (this.state === null)) ? [] : this.state.remotes;
            const services = ((this.state === undefined) || (this.state === null)) ? [] : this.state.services;
            const canvas = ((this.state === undefined) || (this.state === null) || (this.state.canvas === undefined) || (this.state.canvas === null)) ? [] : this.state.canvas.machines;
            const kinds = Object.fromEntries(canvas.map(v => [v.name, v.kind]));
            return machines.map(function (item) {
                const remote = remotes.find(v => v.name === item.name) || {name: item.name, title: item.title, phase: item.phase, left_at: null, machine: null};
                const card = machine_card(remote, kinds[item.name], services.filter(v => (v.remotes || []).includes(item.name)).length, true);
                const why = (item.phase !== 'online') ? 'offline' : ((item.mount_why === null) ? '' : item.mount_why);
                if ((why !== '') && (item.phase === 'online')) {
                    card.lines = [card.lines[0], why];
                    card.meter = null;
                    card.away = true;
                }
                return Object.assign(card, {why, disabled: (why !== '')});
            });
        },
        folder_where_text: function () {
            const form = this.folder_form;
            return (form.remote === '') ? 'not mounted yet' : `${form.remote} · ${form.path || '…'}, ${(form.mode === 'rw') ? 'read and write' : 'read only'}`;
        },
        home_title: function () {
            return ((this.view === null) || (this.view.home === null)) ? 'its machine' : (this.view.home.title || this.view.home.remote);
        },
        home: function () {
            return (this.view === null) ? null : this.view.home;
        },
        home_ready: function () {
            return (this.home !== null) && (this.home.phase === 'ready');
        },
        folders_count: function () {
            return (this.view === null) ? '' : this.view.folders.length;
        },
        // The folders as the page shows them: what serviceman said, with what was sent since
        folders: function () {
            if (this.view === null) {
                return [];
            }
            const out = [];
            for (const folder of this.view.folders) {
                const mounts = folder.mounts.slice();
                for (const key of Object.keys(this.pending)) {
                    const change = this.pending[key];
                    if (change.folder !== folder.name) {
                        continue;
                    }
                    const at = mounts.findIndex(v => v.remote === change.remote);
                    if (change.removed) {
                        if (at !== -1) {
                            mounts[at] = Object.assign({}, mounts[at], {state: 'telling', pending: true, leaving: true});
                        }
                        continue;
                    }
                    const row = {remote: change.remote, title: this.title_of(change.remote), path: change.path, mode: change.mode, state: 'telling', pending: true};
                    if (at === -1) {
                        mounts.push(row);
                    }
                    else {
                        mounts[at] = row;
                    }
                }
                out.push({name: folder.name, created: folder.created, mounts});
            }
            return out;
        },
        // A folder over how many machines have it, the machines it is mounted on, its state; on
        // a phone the machines a line of their own
        folder_columns: function () {
            return [
                {key: 'name', label: 'Name'},
                {key: 'mounts', label: 'Mounted on', fold: 1, phone: 'row'},
                {key: 'state', label: 'Status', phone: 'state'},
            ];
        },
        // The footer: how many folders, mounted where, and how many need a look
        folder_foot: function () {
            const bad = this.folders.filter(v => this.folder_tone(v) === 'bad').length;
            const out = [{text: `${this.folders.length} ${(this.folders.length === 1) ? 'folder' : 'folders'}`, tone: ''}];
            if (bad > 0) {
                out.push({text: `${bad} ${(bad === 1) ? 'needs' : 'need'} you`, tone: 'bad'});
            }
            return out;
        },
        home_options: function () {
            const out = [{value: '', label: 'Pick a VPS…', disabled: true}];
            for (const item of this.view.machines) {
                out.push({value: item.name, label: (item.home_why === null) ? item.title : `${item.title} — ${item.home_why}`, disabled: (item.home_why !== null)});
            }
            return out;
        },
    },
    watch: {
        // The crumbs name the form while it is open
        form_crumb: function (title) {
            this.$emit('form', title);
        },
    },
    beforeUnmount: function () {
        this.$emit('form', '');
    },
    mounted: function () {
        this.refresh();
        const self = this;
        this.timer = setInterval(function () {
            self.refresh();
        }, REFRESH_MS);
    },
    unmounted: function () {
        clearInterval(this.timer);
    },
    methods: {
        refresh: async function () {
            try {
                const answer = await fetch('/api/v1/shared-folders', {cache: 'no-store'});
                const body = await answer.json();
                if (answer.ok === false) {
                    throw new Error(body.error || `serviceman answered ${answer.status}`);
                }
                this.view = body;
                this.load_error = '';
            }
            catch (error) {
                this.load_error = `serviceman did not answer: ${error.message}`;
            }
        },
        // One change sent: its answer is the new view, or a refusal said under the head
        send: async function (method, url, body) {
            this.busy = true;
            try {
                const answer = await fetch(url, {method, headers: {'content-type': 'application/json'}, body: (body === undefined) ? undefined : JSON.stringify(body)});
                const said = await answer.json();
                if (answer.ok === false) {
                    this.note = said.error || `serviceman answered ${answer.status}`;
                    this.bad = true;
                    return false;
                }
                this.note = '';
                this.bad = false;
                this.$emit('changed');
                return true;
            }
            catch (error) {
                this.note = `serviceman did not answer: ${error.message}`;
                this.bad = true;
                return false;
            }
            finally {
                this.busy = false;
            }
        },
        home_set: async function () {
            if (await this.send('POST', '/api/v1/shared-folders/home', {remote: this.home_pick})) {
                await this.refresh();
            }
        },
        folder_step_go: function (index) {
            if ((index > this.step) && (this.folder_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        folder_form_begin: function () {
            const free = this.folder_machines.find(v => v.disabled === false);
            this.folder_form = {name: '', remote: (free === undefined) ? '' : free.value, path: '', mode: 'rw'};
            this.step = 0;
            this.mode = 'steps';
            const self = this;
            this.$nextTick(function () {
                self.$refs.folder_name.focus();
            });
        },
        // The folder, then its first mount when a machine was picked; a mount refused leaves
        // the folder made, said, and mounted later on its row
        folder_create: async function () {
            if (this.folder_ok.ok === false) {
                return;
            }
            const form = this.folder_form;
            if (await this.send('POST', '/api/v1/shared-folders/folders', {name: form.name}) === false) {
                return;
            }
            if (form.remote !== '') {
                await this.send('PUT', `/api/v1/shared-folders/folders/${encodeURIComponent(form.name)}/mounts/${encodeURIComponent(form.remote)}`, {path: form.path, mode: form.mode});
            }
            this.folder_form = null;
            await this.refresh();
        },
        delete_begin: function (folder) {
            this.delete_form = {folder: folder.name, typed: ''};
            const self = this;
            this.$nextTick(function () {
                self.$refs.delete_name[0].focus();
            });
        },
        folder_delete: async function () {
            const name = this.delete_form.folder;
            if (this.delete_form.typed !== name) {
                return;
            }
            if (await this.send('DELETE', `/api/v1/shared-folders/folders/${encodeURIComponent(name)}`, {name: this.delete_form.typed})) {
                this.delete_form = null;
                await this.refresh();
            }
        },
        mount_form_begin: function (folder, row) {
            const free = this.machines_free(folder);
            this.mount_form = {
                folder: folder.name,
                original: (row === null) ? null : row.remote,
                remote: (row === null) ? ((free.length === 0) ? '' : free[0].name) : row.remote,
                path: (row === null) ? `/srv/${folder.name}` : row.path,
                mode: (row === null) ? 'rw' : row.mode,
            };
        },
        // Shown on its way at once; the answer brings the machine's own word on it
        mount_save: async function () {
            const form = this.mount_form;
            const key = `${form.folder}/${form.remote}`;
            this.pending = Object.assign({}, this.pending, {[key]: {folder: form.folder, remote: form.remote, path: form.path, mode: form.mode, removed: false}});
            this.mount_form = null;
            const ok = await this.send('PUT', `/api/v1/shared-folders/folders/${encodeURIComponent(form.folder)}/mounts/${encodeURIComponent(form.remote)}`, {path: form.path, mode: form.mode});
            if (ok) {
                await this.refresh();
            }
            else {
                this.mount_form = form;
            }
            this.pending_drop(key);
        },
        mount_remove: async function (folder, row) {
            const key = `${folder.name}/${row.remote}`;
            this.pending = Object.assign({}, this.pending, {[key]: {folder: folder.name, remote: row.remote, removed: true}});
            if (await this.send('DELETE', `/api/v1/shared-folders/folders/${encodeURIComponent(folder.name)}/mounts/${encodeURIComponent(row.remote)}`)) {
                await this.refresh();
            }
            this.pending_drop(key);
        },
        pending_drop: function (key) {
            const pending = Object.assign({}, this.pending);
            delete pending[key];
            this.pending = pending;
        },
        // The machines a folder is not mounted on yet
        machines_free: function (folder) {
            if (this.view === null) {
                return [];
            }
            return this.view.machines.filter(v => folder.mounts.some(vv => vv.remote === v.name) === false);
        },
        mount_options: function (folder) {
            const machines = (this.mount_form.original === null) ? this.machines_free(folder) : this.view.machines.filter(v => v.name === this.mount_form.original);
            const out = [];
            for (const item of machines) {
                // A machine that is away now is told when it comes back
                const why = ((item.mount_why === null) || (item.phase !== 'online')) ? null : item.mount_why;
                out.push({value: item.name, label: (why === null) ? item.title : `${item.title} — ${why}`, disabled: (why !== null)});
            }
            return out;
        },
        mounted_text: function (folder) {
            const count = folder.mounts.filter(v => v.state === 'mounted').length;
            if (folder.mounts.length === 0) {
                return 'on no machine';
            }
            return `mounted on ${count} of ${folder.mounts.length}`;
        },
        state_of: function (row) {
            return (STATES[row.state] === undefined) ? STATES.error : STATES[row.state];
        },
        state_label: function (row) {
            return (row.leaving === true) ? 'unmounting…' : this.state_of(row).label;
        },
        // What a state that is not plain mounted has to say, on a line of its own under the row:
        // what holds it, or why it was refused, as the machine said it
        why_of: function (row) {
            if ((row.leaving === true) || (row.state === 'mounted') || (row.state === 'telling')) {
                return '';
            }
            if ((row.state === 'busy') && Array.isArray(row.users) && (row.users.length > 0)) {
                const names = Array.from(new Set(row.users.map(v => v.command))).slice(0, 3).join(', ');
                const now = (row.now === 'ro') ? 'read-only' : 'read-write';
                return ((row.now === undefined) || (row.now === null)) ? `In use by ${names}: it changes once they let go.` : `In use by ${names}: still ${now}, and changed once they let go.`;
            }
            return ((row.error === undefined) || (row.error === null)) ? '' : row.error;
        },
        // A folder is wrong where a mount of it failed, behind where one waits or is in use
        folder_tone: function (folder) {
            const dots = folder.mounts.map(v => this.state_of(v).dot);
            if (dots.includes('failed')) {
                return 'bad';
            }
            return (dots.includes('starting') || dots.includes('stopping')) ? 'warn' : '';
        },
        folder_class: function (folder) {
            const tone = this.folder_tone(folder);
            return (tone === '') ? [] : `dt-${tone}`;
        },
        // The line under its name: the first mount that is not plain mounted, its machine and why
        // (or its state where it says no why), else how many machines have it
        folder_line: function (folder) {
            const wrong = folder.mounts.find(v => ['failed', 'starting', 'stopping'].includes(this.state_of(v).dot));
            if (wrong === undefined) {
                return this.mounted_text(folder);
            }
            return `${wrong.title}: ${(this.why_of(wrong) === '') ? this.state_label(wrong) : this.why_of(wrong)}`;
        },
        folder_pill: function (folder) {
            const tone = this.folder_tone(folder);
            if (tone === 'bad') {
                return {tone: 'bad', text: 'failed'};
            }
            if (tone === 'warn') {
                return {tone: 'busy', text: 'on its way'};
            }
            return (folder.mounts.length === 0) ? {tone: 'idle', text: 'not mounted'} : {tone: 'run', text: 'mounted'};
        },
        title_of: function (name) {
            const found = (this.view === null) ? undefined : this.view.machines.find(v => v.name === name);
            return (found === undefined) ? name : found.title;
        },
    },
};

export default shared_folders_pane;
