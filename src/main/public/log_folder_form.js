import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import log_files_said from './log_files_said.js';
import log_folder_service_of from './log_folder_service_of.js';
import log_folders_write from './log_folders_write.js';
import remote_fs_base from './remote_fs_base.js';
import step_frame from './step_frame.js';

// A service's name, as the config takes it
const RE_SERVICE = /^[a-z0-9][a-z0-9_.-]*$/i;

// A folder the machine's agent reads besides its containers: which one, or which of its files, and
// the service their lines are about; a new one's, step by step, or one there is, changed on its
// own page.
//
//     remote   the machine's name
//     dirs     the folders it reads now, [{path, service}], as the status has them
//     folder   the one of them changed; null for a new one
//
// Emits: saved(path), once it is written; cancel
const log_folder_form = {
    template: `
<step-frame :says="((folder === null) ? 'A folder whose files are read besides the containers, a line at a time.' : '')" :steps="steps" :step="step" :mode="mode_now" :switchable="(folder === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" busy_label="Saving…" :create_label="((folder === null) ? 'Add the folder' : 'Save')" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('cancel')" @create="save">
    <template #folder>
        <div class="sf-field">
            <label for="log-folder-path">Folder</label>
            <folder-field id="log-folder-path" ref="path" v-model="path" :base="files_base" :files_say="log_files_said" none_says="it is read once it is there" use_row class="sf-mono" :class="{wrong: (path_said !== '')}" placeholder="/var/log/nginx" autocorrect="off" aria-describedby="log-folder-path-says" @found="found = $event" @enter="keydown_enter"/>
            <p v-if="(path_said !== '')" id="log-folder-path-says" class="sf-hint bad">{{ path_said }}</p>
            <p v-else-if="(path_found !== null)" id="log-folder-path-says" class="sf-hint" :class="path_found.tone">{{ path_found.text }}</p>
            <p v-else id="log-folder-path-says" class="sf-hint">From <code>/</code> or <code>~/</code> on this machine; for some of its files alone, with a pattern: <code>~/app/logs/*.log</code></p>
        </div>
        <p class="sf-info">A file there already is read from where it ends now, and one that appears later from its start. Compressed and hidden files are left alone, and so are the folders in it.</p>
    </template>
    <template #service>
        <div class="sf-field">
            <label for="log-folder-service">Service</label>
            <input id="log-folder-service" v-model.trim="service" class="sf-mono" :class="{wrong: (service_said !== '')}" :placeholder="(service_auto || 'nginx')" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="log-folder-service-says" @keydown.enter.prevent="keydown_enter">
            <p v-if="(service_said !== '')" id="log-folder-service-says" class="sf-hint bad">{{ service_said }}</p>
            <p v-else-if="(service_auto === '')" id="log-folder-service-says" class="sf-hint">Letters, digits, - . and _</p>
            <p v-else id="log-folder-service-says" class="sf-hint">Empty: <code>{{ service_auto }}</code>, the folder's own name</p>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span>{{ files_line }}</span></p>
        <p v-if="(service_now !== '')" class="sum-line"><span>as the service <code>{{ service_now }}</code></span></p>
    </template>
    <template #note>
        <span :class="(bad ? 'bad' : 'muted')" role="status">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'folder-field': folder_field, 'step-frame': step_frame},
    props: {
        remote: {type: String, required: true},
        dirs: {type: Array, required: true},
        folder: {type: Object, default: null},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        // found: what is at the path, once its field has looked
        const [path, service] = (this.folder === null) ? ['', ''] : [this.folder.path, this.folder.service || ''];
        return {path, found: null, service, step: 0, mode: 'steps', note: '', bad: false, busy: false, log_files_said};
    },
    computed: {
        files_base: function () {
            return remote_fs_base(this.remote);
        },
        // A change is one page; a new one step by step, or one page
        mode_now: function () {
            return (this.folder === null) ? this.mode : 'page';
        },
        path_said: function () {
            const path = this.path;
            if (path === '') {
                return '';
            }
            if (/^~?\//.test(path) === false) {
                return 'A path from / or ~/ on this machine';
            }
            if (path.slice(0, path.lastIndexOf('/')).includes('*')) {
                return 'A * goes in the last part alone, like /var/log/nginx/*.log';
            }
            if (this.dirs.some(v => (v.path === path) && ((this.folder === null) || (v.path !== this.folder.path)))) {
                return 'It is read already';
            }
            if ((this.found !== null) && (this.found.is === 'file') && (this.found.path === path)) {
                return `A file, not a folder: to read it alone, write ${path}*`;
            }
            return '';
        },
        path_found: function () {
            return folder_found_said(this.found, this.path, 'it is read once it is there');
        },
        service_said: function () {
            return ((this.service === '') || RE_SERVICE.test(this.service)) ? '' : 'Letters, digits, - . and _, a letter or a digit first';
        },
        service_auto: function () {
            return log_folder_service_of(this.path);
        },
        service_now: function () {
            return this.service || this.service_auto;
        },
        // Which files are read, in words
        files_line: function () {
            if ((this.path === '') || (this.path_said !== '')) {
                return 'no folder yet';
            }
            const at = this.path.lastIndexOf('/');
            const last = this.path.slice(at + 1);
            return last.includes('*') ? `every ${last} in ${this.path.slice(0, at) || '/'}` : `every file in ${this.path}`;
        },
        steps: function () {
            return [
                {key: 'folder', name: 'Folder', question: 'Which folder is read?', says: 'Every file in it, a line at a time, from the moment it is added.', answer: (this.path_said === '') ? this.path : ''},
                {key: 'service', name: 'Service', question: 'What are its lines about?', says: 'The name they are found by in Logline, beside this machine\'s.', answer: (this.service_said === '') ? this.service_now : ''},
            ];
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            const found = [
                {key: 'folder', text: (this.path === '') ? 'A folder first' : this.path_said},
                {key: 'service', text: (this.service_now === '') ? 'A service first: this folder has no name of its own' : this.service_said},
            ];
            return found.filter(v => (v.text !== ''));
        },
        step_ok: function () {
            const key = this.steps[this.step].key;
            const why = this.waits.find(v => (this.mode_now === 'page') || (v.key === key));
            return (why === undefined) ? {ok: true, why: ''} : {ok: false, why: why.text};
        },
    },
    methods: {
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.report('', false);
            this.step = index;
        },
        // Enter in a box is Next, and Save where there is no next
        keydown_enter: function () {
            if ((this.mode_now === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            this.save();
        },
        save: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.report(this.waits[0].text, true);
                this.step = this.steps.findIndex(v => (v.key === this.waits[0].key));
                return;
            }
            const mine = {path: this.path, service: this.service || null};
            const dirs = this.dirs.map(v => ((this.folder !== null) && (v.path === this.folder.path)) ? mine : v);
            this.busy = true;
            this.report('', false);
            const problem = await log_folders_write(this.remote, dirs.includes(mine) ? dirs : dirs.concat([mine]));
            this.busy = false;
            if (problem !== null) {
                this.report(problem, true);
                return;
            }
            this.report('saved', false);
            this.$emit('saved', mine.path);
        },
    },
    mounted: function () {
        if (this.folder === null) {
            this.$refs.path.focus({preventScroll: true});
        }
    },
};

export default log_folder_form;
