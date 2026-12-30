import service_script from './service_script.js';

// A new version of what a service runs or serves, asked in its card's head: a folder or a file
// picked on this computer, or a script that sends one. Nothing is sent before something is picked.
//
//     view    a service of the status, an app folder or a folder of files
//     busy    one is on its way: nothing is picked meanwhile
//
// Emits: picked(event), the change of the file box; cancel
const service_version = {
    template: `
<div class="fact-form svc-version">
    <p class="var-line"><b>A new version</b> <span>{{ goes_says }}</span></p>
    <div class="fact-form-acts">
        <button type="button" :disabled="busy" @click="$refs.folder.click()">A folder…</button>
        <button type="button" :disabled="busy" @click="$refs.file.click()">{{ is_files ? 'A zip or a page…' : 'A zip…' }}</button>
        <button v-if="(view.app_folder !== null)" type="button" class="link" :aria-expanded="is_scripted" @click="is_scripted = (is_scripted === false)">from a script</button>
        <button type="button" class="svc-version-cancel" @click="$emit('cancel')">Cancel</button>
        <input ref="folder" type="file" webkitdirectory hidden @change="$emit('picked', $event)">
        <input ref="file" type="file" :accept="accepts" hidden @change="$emit('picked', $event)">
    </div>
    <service-script v-if="is_scripted" :view="view"/>
</div>
`,
    components: {'service-script': service_script},
    props: {
        view: {type: Object, required: true},
        busy: {type: Boolean, default: false},
    },
    emits: ['cancel', 'picked'],
    data: function () {
        return {is_scripted: false};
    },
    computed: {
        is_files: function () {
            return (this.view.type === 'files');
        },
        accepts: function () {
            return this.is_files ? '.zip,application/zip,.html,.htm,text/html' : '.zip,application/zip';
        },
        goes_says: function () {
            return this.is_files ? 'goes in the place of every file it has, as soon as it is picked.' : 'goes in the place of all it has but data/, as soon as it is picked; it is down meanwhile.';
        },
    },
};

export default service_version;
