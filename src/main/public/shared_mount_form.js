import control_call from './control_call.js';
import form_icons from './form_icons.js';
import machine_tile from './machine_tile.js';
import shared_mount_fields from './shared_mount_fields.js';
import step_frame from './step_frame.js';

// A shared folder on one more machine, or changed on one it is mounted on: the machine, its
// path there, what may be done with it.
//
//     folder    the folder's name
//     mount     the mount changed, {remote, path, mode}; null for one more
//     tiles     the machines it is not on yet, as shared_machine_tiles makes them
//
// Emits: saved, once serviceman has it; cancel
const shared_mount_form = {
    template: `
<step-frame :title="((mount === null) ? ('Mount ' + folder) : '')" :steps="steps" :step="0" mode="page" :switchable="false" :busy="busy" busy_label="Saving…" :create_label="((mount === null) ? 'Mount' : 'Save')" @typed="note = ''" @cancel="$emit('cancel')" @create="save">
    <template #machine>
        <div class="machine-cards" role="radiogroup" aria-label="Machine">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === remote)" :disabled="(item.why !== '')" :title="((item.away && (item.why === '')) ? 'offline: mounts when back' : item.why)" @click="remote = item.value"/>
        </div>
    </template>
    <template #place>
        <shared-mount-fields v-model:path="path" v-model:mode="access" :remote="remote" :own="((mount === null) ? '' : mount.path)"/>
    </template>
    <template #summary>
        <p v-for="row of sum_rows" :key="row.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><span class="sum-name">{{ row.name }}</span><span :class="{mono: row.mono}">{{ row.value }}</span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'machine-tile': machine_tile, 'shared-mount-fields': shared_mount_fields, 'step-frame': step_frame},
    props: {
        folder: {type: String, required: true},
        mount: {type: Object, default: null},
        tiles: {type: Array, required: true},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        if (this.mount !== null) {
            return {remote: this.mount.remote, path: this.mount.path, access: this.mount.mode, note: '', busy: false};
        }
        const free = this.tiles.find(v => v.away === false);
        return {remote: (free === undefined) ? '' : free.value, path: `/srv/${this.folder}`, access: 'rw', note: '', busy: false};
    },
    computed: {
        // What it comes to, a value a line: [{key, name, icon, value, mono}]
        sum_rows: function () {
            return [
                {key: 'name', name: 'Name', icon: form_icons.label, value: this.folder, mono: true},
                {key: 'machine', name: 'Machine', icon: form_icons.machine, value: this.remote || 'none', mono: false},
                {key: 'path', name: 'Folder', icon: form_icons.folder, value: this.path || 'none', mono: (this.path !== '')},
                {key: 'mode', name: 'Mode', icon: form_icons.mode, value: (this.access === 'rw') ? 'read-write' : 'read-only', mono: false},
            ];
        },
        steps: function () {
            const place = {key: 'place', name: 'Folder', answer: this.path};
            return (this.mount === null) ? [{key: 'machine', name: 'Machine', answer: this.remote}, place] : [place];
        },
    },
    methods: {
        save: async function () {
            if ((this.remote === '') || (this.path === '')) {
                this.note = (this.remote === '') ? 'Machine required' : 'Folder required';
                return;
            }
            this.busy = true;
            this.note = '';
            try {
                await control_call(`/api/v1/shared-folders/folders/${encodeURIComponent(this.folder)}/mounts/${encodeURIComponent(this.remote)}`, 'PUT', {path: this.path, mode: this.access});
                this.$emit('saved');
            }
            catch (error) {
                this.note = error.message;
            }
            finally {
                this.busy = false;
            }
        },
    },
};

export default shared_mount_form;
