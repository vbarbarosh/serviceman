import data_table from './data_table.js';
import machine_icons from './machine_icons.js';
import name_cell from './name_cell.js';
import page_under from './page_under.js';
import shared_mount_form from './shared_mount_form.js';
import shared_mount_said from './shared_mount_said.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

// The rest of a shared folder's page: every machine it is mounted on, each with a page of its
// own where its path and its mode are changed, the form that mounts it on one more, and, once
// asked for, the box that deletes it with every file in it.
//
//     folder      the folder, as GET /api/v1/shared-folders has it: {name, mounts}
//     tiles       every machine there is, as shared_machine_tiles makes them
//     deleting    whether the box that deletes it is open
//     busy        whether a change is on its way
//     note        what the last one was refused for, or ''
//
// Emits: saved, a mount written; unmount(mount); delete, its name typed again; delete_end;
// remote(name), to go to the machine
const shared_folder_page = {
    template: `
<form v-if="deleting" class="card sf-delete" @submit.prevent="submit_delete">
    <p>Deleting <b>{{ folder.name }}</b> deletes every file in it. juicefs keeps them in its trash for a day, and then they are gone. Type its name to go on:</p>
    <div class="row-of">
        <input ref="typed" v-model.trim="typed" :placeholder="folder.name" spellcheck="false" aria-label="The folder's name, typed again">
        <button type="submit" class="danger" :disabled="((typed !== folder.name) || busy)">Delete {{ folder.name }}</button>
        <button type="button" :disabled="busy" @click="$emit('delete_end')">Cancel</button>
    </div>
</form>
<data-table title="Mounted on" :columns="COLUMNS" :rows="folder.mounts" row_key="remote" :name_of="(v => v.title)" :row_class="row_class" :under="[step]" :page_facts="false" :says_of="mount_says" :note="note" note_bad framed empty_title="On no machine yet" :empty_icon="machine_icons.server" empty="Each machine that mounts it has the same files, at a path of its own.">
    <template #empty_act><button type="button" class="primary" @click="click_mount">Mount on a machine…</button></template>
    <template #cell="{row: mount, column}">
        <name-cell v-if="(column.key === 'title')" :icon="icon_of(mount.remote)" :name="mount.title" :line="shared_mount_said(mount).why" :tone="((shared_mount_said(mount).tone === 'bad') ? 'bad' : '')"/>
        <code v-else-if="(column.key === 'path')">{{ mount.path }}</code>
        <span v-else-if="(column.key === 'mode')">{{ (mount.mode === 'rw') ? 'read and write' : 'read only' }}</span>
        <state-pill v-else-if="(column.key === 'state')" :tone="shared_mount_said(mount).tone" :text="shared_mount_said(mount).label"/>
    </template>
    <template #actions="{row: mount}">
        <button type="button" @click="$emit('remote', mount.remote)">Go to the machine</button>
        <button type="button" title="Its files stay in the folder, on every other machine that mounts it" :disabled="busy" @click="$emit('unmount', mount)">Unmount</button>
    </template>
    <template #page="{row: mount}">
        <shared-mount-form :key="mount.remote" :folder="folder.name" :mount="mount" :tiles="[]" @cancel="leave" @saved="saved"/>
    </template>
</data-table>
<under-page :at="[step, 'new']" name="Mount on a machine" :title="('Mount ' + folder.name + ' on a machine')">
    <shared-mount-form :folder="folder.name" :tiles="tiles_free" @cancel="leave" @saved="saved"/>
</under-page>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'shared-mount-form': shared_mount_form, 'state-pill': state_pill, 'under-page': under_page},
    props: {
        folder: {type: Object, required: true},
        tiles: {type: Array, required: true},
        deleting: {type: Boolean, required: true},
        busy: {type: Boolean, required: true},
        note: {type: String, required: true},
    },
    emits: ['delete', 'delete_end', 'remote', 'saved', 'unmount'],
    data: function () {
        return {typed: '', machine_icons, COLUMNS};
    },
    computed: {
        // The folder's own step in the address
        step: function () {
            return page_under.step_of(this.folder.name);
        },
        // The machines it is not mounted on yet
        tiles_free: function () {
            return this.tiles.filter(v => this.folder.mounts.some(vv => (vv.remote === v.value)) === false);
        },
    },
    watch: {
        deleting: {
            immediate: true,
            handler: function (deleting) {
                this.typed = '';
                if (deleting) {
                    this.$nextTick(() => this.$refs.typed.focus());
                }
            },
        },
    },
    methods: {
        shared_mount_said,
        // The line under a machine's name on its page: what is wrong, or what it has of the folder
        mount_says: function (mount) {
            const said = shared_mount_said(mount);
            return {text: said.why || `${this.folder.name} at ${mount.path}, ${(mount.mode === 'rw') ? 'read and write' : 'read only'}`, tone: (said.tone === 'bad') ? 'bad' : ''};
        },
        icon_of: function (remote) {
            const tile = this.tiles.find(v => v.value === remote);
            return (tile === undefined) ? machine_icons.server : tile.icon;
        },
        row_class: function (mount) {
            const tone = shared_mount_said(mount).tone;
            return (tone === 'bad') ? ['dt-bad'] : ((tone === 'busy') ? ['dt-warn'] : []);
        },
        click_mount: function () {
            page_under.open([this.step, 'new'], 'Mount on a machine');
        },
        submit_delete: function () {
            if (this.typed === this.folder.name) {
                this.$emit('delete');
            }
        },
        leave: function () {
            page_under.leave();
        },
        saved: function () {
            page_under.leave();
            this.$emit('saved');
        },
    },
    // Its box is asked for anew each time
    beforeUnmount: function () {
        this.$emit('delete_end');
    },
};

// A machine over what is wrong there, its path, its mode, how it stands
const COLUMNS = [
    {key: 'title', label: 'Machine'},
    {key: 'path', label: 'Its folder there', fold: 2, phone: 'row'},
    {key: 'mode', label: 'Mode', fold: 1},
    {key: 'state', label: 'Status', phone: 'state'},
];

export default shared_folder_page;
