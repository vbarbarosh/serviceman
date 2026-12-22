// Where a shared folder is on one machine, and what may be done with it there: asked when the
// folder is made, when it is mounted on one more machine, and changed on that machine's page.
//
// v-model: path and mode, 'rw' or 'ro'
const shared_mount_fields = {
    template: `
<div class="sf-field">
    <label for="sf-path">Its folder on {{ remote }}</label>
    <input id="sf-path" :value="path" class="sf-mono" placeholder="/srv/media" spellcheck="false" @input="$emit('update:path', $event.target.value.trim())">
    <p class="sf-hint">a path that holds files is refused: the folder would hide them</p>
</div>
<div class="sf-inline">
    <b>On {{ remote }} it is</b>
    <span class="seg" role="radiogroup" aria-label="Mode">
        <button type="button" role="radio" :class="{on: (mode === 'rw')}" :aria-checked="(mode === 'rw')" @click="$emit('update:mode', 'rw')">read and write</button>
        <button type="button" role="radio" :class="{on: (mode === 'ro')}" :aria-checked="(mode === 'ro')" @click="$emit('update:mode', 'ro')">read only</button>
    </span>
</div>
`,
    props: {
        remote: {type: String, required: true},
        path: {type: String, required: true},
        mode: {type: String, required: true},
    },
    emits: ['update:mode', 'update:path'],
};

export default shared_mount_fields;
