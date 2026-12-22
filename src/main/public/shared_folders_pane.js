import CATEGORIES from './categories.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import shared_folder_form from './shared_folder_form.js';
import shared_folder_page from './shared_folder_page.js';
import shared_machine_tiles from './shared_machine_tiles.js';
import shared_mount_said from './shared_mount_said.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

// How often an open pane asks how the mounts stand: a mount on its way lands within seconds
const REFRESH_MS = 5000;

// Shared folders: one folder, the same on every machine that mounts it, at a path of that
// machine's own, read-write or read-only. Their home is one VPS, where Redis keeps the names and
// Garage the bytes; each machine mounts them with juicefs, through its root half, and encrypts
// the bytes before they leave it. A change is marked on its way until the machine says how it
// stands.
const shared_folders_pane = {
    template: `
<article id="detail" class="list shared-folders">
    <page-head category="shared-folders" :count="folders_count">
        <template #acts>
            <button type="button" class="primary" :disabled="(home_ready === false)" :title="(home_ready ? '' : 'A shared folder needs its home first: set it up below')" @click="click_new_folder"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New shared folder</button>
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
    <data-table v-if="(home_ready || ((view !== null) && (home === null)))" :columns="folder_columns" :rows="folders" row_key="name" :under="[]" :page_facts="false" :note="note" :note_bad="bad" :row_class="folder_class" framed :foot="folder_foot" :empty_icon="SHARED_ICON" empty_title="No shared folders yet" :empty="(home_ready ? 'A shared folder is the same on every machine that mounts it, each at a path of its own.' : 'Once the home is set up, a shared folder is the same on every machine that mounts it, each at a path of its own.')">
        <template v-if="home_ready" #empty_act><button type="button" class="primary" @click="click_new_folder"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New shared folder</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'name')" :icon="SHARED_ICON" :name="row.name" :line="folder_line(row)" :tone="folder_tone(row)"/>
            <span v-else-if="(column.key === 'mounts')" class="sf-mounted"><template v-for="(mount, index) of row.mounts" :key="mount.remote"><template v-if="(index > 0)"> · </template><b>{{ mount.title }}</b> <span class="muted">{{ (mount.mode === 'rw') ? 'rw' : 'ro' }}</span></template><span v-if="(row.mounts.length === 0)" class="muted">on no machine</span></span>
            <state-pill v-else-if="(column.key === 'state')" :tone="folder_pill(row).tone" :text="folder_pill(row).text"/>
        </template>
        <template #actions="{row: folder}">
            <button type="button" :disabled="(tiles.length === folder.mounts.length)" :title="((tiles.length === folder.mounts.length) ? 'mounted on every machine already' : '')" @click="click_mount(folder)">Mount on a machine…</button>
            <button type="button" class="danger" :disabled="(folder.mounts.length > 0)" :title="((folder.mounts.length > 0) ? 'unmount it everywhere first' : '')" @click="click_delete(folder)">Delete…</button>
        </template>
        <template #page="{row: folder}">
            <shared-folder-page :folder="folder" :tiles="tiles" :deleting="(deleting === folder.name)" :busy="busy" :note="note" @delete="folder_delete(folder)" @delete_end="deleting = null" @remote="$emit('remote', $event)" @saved="saved" @unmount="unmount(folder, $event)"/>
        </template>
    </data-table>
    <under-page v-if="home_ready" :at="['new']" name="New shared folder">
        <shared-folder-form :tiles="tiles" :home_title="home_title" @cancel="leave" @made="made"/>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'page-head': page_head, 'shared-folder-form': shared_folder_form, 'shared-folder-page': shared_folder_page, 'state-pill': state_pill, 'under-page': under_page},
    props: ['state'],
    emits: ['changed', 'remote'],
    data: function () {
        return {
            SHARED_ICON: CATEGORIES.find(v => v.key === 'shared-folders').icon,
            view: null,
            load_error: '',
            home_pick: '',
            // The folder whose page asks for its name before it is deleted; null for none
            deleting: null,
            busy: false,
            note: '',
            bad: false,
            timer: null,
        };
    },
    computed: {
        home_title: function () {
            return (this.home === null) ? 'its machine' : (this.home.title || this.home.remote);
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
        folders: function () {
            return (this.view === null) ? [] : this.view.folders;
        },
        // The machines a folder can be mounted on, as the forms' tiles
        tiles: function () {
            return (this.view === null) ? [] : shared_machine_tiles(this.view.machines, this.state);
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
    mounted: function () {
        this.refresh(true);
        this.timer = setInterval(() => this.refresh(true), REFRESH_MS);
    },
    unmounted: function () {
        clearInterval(this.timer);
    },
    methods: {
        // How it stands: `live` asks each machine now, false is what each said last, at once. With
        // no home yet nothing is open but the list, where the home is set up
        refresh: async function (live) {
            try {
                this.view = await control_call(live ? '/api/v1/shared-folders' : '/api/v1/shared-folders?live=0', 'GET');
                this.load_error = '';
                if ((this.home_ready === false) && this.$el.isConnected) {
                    page_under.leave();
                }
            }
            catch (error) {
                this.load_error = `serviceman did not answer: ${error.message}`;
            }
        },
        // One change asked for: whether it was done; what it was refused for is said on the page
        send: async function (method, url, body) {
            this.busy = true;
            this.note = '';
            this.bad = false;
            try {
                await control_call(url, method, body);
                await this.saved();
                return true;
            }
            catch (error) {
                this.note = error.message;
                this.bad = true;
                return false;
            }
            finally {
                this.busy = false;
            }
        },
        saved: async function () {
            this.$emit('changed');
            await this.refresh(false);
        },
        home_set: function () {
            return this.send('POST', '/api/v1/shared-folders/home', {remote: this.home_pick});
        },
        click_new_folder: function () {
            page_under.open(['new'], 'New shared folder');
        },
        leave: function () {
            page_under.leave();
        },
        // A new folder is there; note is what its first mount was refused for, or ''
        made: function (note) {
            this.note = note;
            this.bad = (note !== '');
            page_under.leave();
            return this.saved();
        },
        click_mount: function (folder) {
            page_under.open([page_under.step_of(folder.name), 'new'], 'Mount on a machine');
        },
        // Its page, where its name is typed again
        click_delete: function (folder) {
            page_under.open([page_under.step_of(folder.name)], folder.name);
            this.deleting = folder.name;
        },
        folder_delete: async function (folder) {
            const url = `/api/v1/shared-folders/folders/${encodeURIComponent(folder.name)}`;
            if (await this.send('DELETE', url, {name: folder.name}) && page_under.is_open([page_under.step_of(folder.name)])) {
                page_under.leave();
            }
        },
        // From its own page the way out is to the folder's
        unmount: async function (folder, mount) {
            const at = [page_under.step_of(folder.name), page_under.step_of(mount.remote)];
            const url = `/api/v1/shared-folders/folders/${encodeURIComponent(folder.name)}/mounts/${encodeURIComponent(mount.remote)}`;
            if (await this.send('DELETE', url) && page_under.is_open(at)) {
                page_under.leave();
            }
        },
        mounted_text: function (folder) {
            const count = folder.mounts.filter(v => v.state === 'mounted').length;
            if (folder.mounts.length === 0) {
                return 'on no machine';
            }
            return `mounted on ${count} of ${folder.mounts.length}`;
        },
        // A folder is wrong where a mount of it failed, behind where one waits or is in use
        folder_tone: function (folder) {
            const tones = folder.mounts.map(v => shared_mount_said(v).tone);
            if (tones.includes('bad')) {
                return 'bad';
            }
            return tones.includes('busy') ? 'warn' : '';
        },
        folder_class: function (folder) {
            const tone = this.folder_tone(folder);
            return (tone === '') ? [] : `dt-${tone}`;
        },
        // The line under its name: the first mount that is not plain mounted, its machine and why
        // (or its state where it says no why), else how many machines have it
        folder_line: function (folder) {
            const wrong = folder.mounts.find(v => ['bad', 'busy'].includes(shared_mount_said(v).tone));
            if (wrong === undefined) {
                return this.mounted_text(folder);
            }
            const said = shared_mount_said(wrong);
            return `${wrong.title}: ${said.why || said.label}`;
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
    },
};

export default shared_folders_pane;
