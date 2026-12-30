import control_call from './control_call.js';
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
<step-frame :says="((mount === null) ? (folder + ' on one more machine, at a path of its own there.') : '')" :steps="steps" :step="0" mode="page" :switchable="false" :busy="busy" busy_label="Saving…" :create_label="((mount === null) ? 'Mount it' : 'Save')" @typed="note = ''" @cancel="$emit('cancel')" @create="save">
    <template #machine>
        <div class="machine-cards" role="radiogroup" aria-label="The machine">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === remote)" :disabled="(item.why !== '')" :title="((item.away && (item.why === '')) ? 'offline: mounted once it is back' : item.why)" @click="remote = item.value"/>
        </div>
    </template>
    <template #place>
        <shared-mount-fields v-model:path="path" v-model:mode="access" :remote="remote" :own="((mount === null) ? '' : mount.path)"/>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span class="mono">{{ folder }}</span></p>
        <p class="sum-line"><span>{{ remote || 'no machine yet' }} · {{ path || '…' }}, {{ (access === 'rw') ? 'read and write' : 'read only' }}</span></p>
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
        steps: function () {
            const place = {key: 'place', name: 'Where', question: 'Where is it there?', says: 'Every machine that mounts it sees the same folder.', answer: this.path};
            return (this.mount === null) ? [{key: 'machine', name: 'Machine', question: 'Which machine gets it?', says: 'Every machine that mounts it sees the same folder.', answer: this.remote}, place] : [place];
        },
    },
    methods: {
        save: async function () {
            if ((this.remote === '') || (this.path === '')) {
                this.note = (this.remote === '') ? 'The machine first' : 'Its folder on that machine first';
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
