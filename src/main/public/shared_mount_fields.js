import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import remote_fs_base from './remote_fs_base.js';

// Where a shared folder is on one machine, and what may be done with it there: asked when the
// folder is made, when it is mounted on one more machine, and changed on that machine's page.
//
//     remote     the machine's name, '' while none is picked
//     own        its path there now, where it is changed: what is in it is the shared folder's
//
// v-model: path and mode, 'rw' or 'ro'
const shared_mount_fields = {
    template: `
<div class="sf-field">
    <label for="sf-path">Its folder on {{ remote || 'the machine' }}</label>
    <folder-field id="sf-path" :model-value="path" :base="files_base" :where="remote" none_says="it will be made" use_row empty :own="own" full class="sf-mono" placeholder="/srv/media" @update:model-value="$emit('update:path', $event)" @found="found = $event"/>
    <p class="sf-hint" :class="says.tone">{{ says.text }}</p>
</div>
<div class="sf-inline">
    <b>On {{ remote || 'the machine' }} it is</b>
    <span class="seg" role="radiogroup" aria-label="Mode">
        <button type="button" role="radio" :class="{on: (mode === 'rw')}" :aria-checked="(mode === 'rw')" @click="$emit('update:mode', 'rw')">read and write</button>
        <button type="button" role="radio" :class="{on: (mode === 'ro')}" :aria-checked="(mode === 'ro')" @click="$emit('update:mode', 'ro')">read only</button>
    </span>
</div>
`,
    components: {'folder-field': folder_field},
    props: {
        remote: {type: String, required: true},
        own: {type: String, default: ''},
        path: {type: String, required: true},
        mode: {type: String, required: true},
    },
    emits: ['update:mode', 'update:path'],
    data: function () {
        // found: what is at the path, once its field has looked
        return {found: null};
    },
    computed: {
        files_base: function () {
            return remote_fs_base(this.remote);
        },
        says: function () {
            return folder_found_said(this.found, this.path, '') || {text: 'a path that holds files is refused: the folder would hide them', tone: ''};
        },
    },
};

export default shared_mount_fields;
