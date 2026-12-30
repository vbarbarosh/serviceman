import app_host_of from './app_host_of.js';
import app_name_field from './app_name_field.js';
import app_name_free from './app_name_free.js';
import app_name_wrong from './app_name_wrong.js';
import control_call from './control_call.js';
import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import machine_tile from './machine_tile.js';
import remote_fs_base from './remote_fs_base.js';
import step_frame from './step_frame.js';

// A new file browser, step by step: serviceman's File Manager put on a machine as an app of its
// own, over one folder there, a folder kept for it or one of that machine; it opens on that
// folder and never leaves it.
//
//     tiles     the machines there are, as machine_tiles makes them
//     names     the names every service has
//     suffix    what an app's address has after its name: localhost
//
// Emits: made(said), what was answered; cancel
const app_file_browser_add = {
    template: `
<step-frame says="A folder of a machine, opened in the browser by an app of its own." :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Make the file browser" busy_label="Making…" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="make">
    <template #machine>
        <div v-if="(tiles.length > 0)" class="machine-cards" role="radiogroup" aria-label="The machine its files are on">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === remote)" :disabled="item.away" :title="(item.away ? 'offline' : '')" @click="remote = item.value"/>
        </div>
        <p v-else class="sf-hint">No machine yet. It runs where an agent is: add a remote first.</p>
    </template>
    <template #folder>
        <div class="kind-tiles two" role="radiogroup" aria-label="The folder it opens">
            <button type="button" role="radio" class="kind-tile" :class="{on: (from === 'kept')}" :aria-checked="(from === 'kept')" @click="from = 'kept'">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>
                <b>A folder kept for it</b>
                <span class="muted">made in the agent's data/ on {{ remote || 'that machine' }}, and gone when the agent goes</span>
            </button>
            <button type="button" role="radio" class="kind-tile" :class="{on: (from === 'machine')}" :aria-checked="(from === 'machine')" @click="from = 'machine'">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="FOLDER_ICON"/></span>
                <b>A folder of the machine</b>
                <span class="muted">by its full path, never one of the system's own</span>
            </button>
        </div>
        <div v-if="(from === 'machine')" class="sf-field">
            <label for="app-new-path">Its path on {{ remote || 'that machine' }}</label>
            <folder-field id="app-new-path" v-model="path" :base="files_base" :where="remote" none_says="it will be made" use_row full class="sf-mono" :class="{wrong: is_path_wrong}" placeholder="/srv/photos" aria-describedby="app-new-path-hint" :aria-invalid="is_path_wrong" @found="found = $event" @enter="go_on"/>
            <p id="app-new-path-hint" class="sf-hint" :class="path_says.tone">{{ path_says.text }}</p>
        </div>
        <p class="sf-info"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/></svg><span>Whoever opens it can read, change and delete everything in that folder: put it behind a wall on its page, at Address.</span></p>
    </template>
    <template #name>
        <app-name-field v-model="name" :wrong="name_wrong" :suffix="suffix" placeholder="files" @enter="go_on"/>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="line of lines" :key="line.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/>
                <span class="cr-text"><span>{{ line.text }}</span><span class="muted">{{ line.note }}</span></span>
                <button type="button" class="link" @click="step = steps.findIndex(v => (v.key === line.key))">Change</button>
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}<template v-if="(line.note !== '')">, {{ line.note }}</template></span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'app-name-field': app_name_field, 'folder-field': folder_field, 'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        tiles: {type: Array, required: true},
        names: {type: Array, required: true},
        suffix: {type: String, required: true},
    },
    emits: ['cancel', 'made'],
    data: function () {
        // remote: the first machine online, picked for you; from: 'kept' or 'machine'; found: what
        // is at the path, once its field has looked
        const free = this.tiles.find(v => (v.away === false));
        return {FOLDER_ICON: ICONS.folder, remote: (free === undefined) ? '' : free.value, from: 'kept', path: '', found: null, name: app_name_free('files', this.names), step: 0, mode: 'steps', busy: false, note: ''};
    },
    computed: {
        // The machine, the folder, the name, then Check, which on one page is the summary beside it
        steps: function () {
            const out = [
                {key: 'machine', name: 'Machine', question: 'Which machine are the files on?', says: 'serviceman\'s File Manager runs there, as an app of its own.', answer: this.remote},
                {key: 'folder', name: 'Folder', question: 'Which folder does it open?', says: 'It opens on that folder, and never leaves it.', answer: (this.from === 'kept') ? 'kept for it' : this.path},
                {key: 'name', name: 'Name', question: 'What is it called?', says: 'Its address is named after it.', answer: this.name},
            ];
            if (this.mode === 'steps') {
                out.push({key: 'check', name: 'Check', question: 'Check, then make it', says: 'It is sent to the machine, and starts on its first visit.', answer: ''});
            }
            return out;
        },
        tile: function () {
            return this.tiles.find(v => (v.value === this.remote)) || null;
        },
        machine_wrong: function () {
            if (this.tiles.every(v => v.away)) {
                return 'No machine can run it now: it needs one online';
            }
            if (this.tile === null) {
                return 'A machine first';
            }
            return this.tile.away ? `${this.remote} is offline: another machine` : '';
        },
        files_base: function () {
            return remote_fs_base(this.remote);
        },
        path_found: function () {
            return folder_found_said(this.found, this.path, '');
        },
        path_wrong: function () {
            if ((this.from === 'machine') && (this.path_found !== null) && (this.path_found.tone === 'bad')) {
                return this.path_found.text;
            }
            return ((this.from === 'kept') || this.path.startsWith('/')) ? '' : 'A full path, like /srv/photos';
        },
        path_says: function () {
            return this.is_path_wrong ? {text: this.path_wrong, tone: 'bad'} : (this.path_found || {text: 'made when it is not there', tone: ''});
        },
        // Said in red once something is typed; an empty one is said beside Next
        is_path_wrong: function () {
            return (this.path !== '') && (this.path_wrong !== '');
        },
        // On its way its name is its own, though serviceman may list it before it answers
        name_wrong: function () {
            return this.busy ? '' : app_name_wrong(this.name, this.names);
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            return [{key: 'machine', text: this.machine_wrong}, {key: 'folder', text: this.path_wrong}, {key: 'name', text: this.name_wrong}].filter(v => (v.text !== ''));
        },
        // What the open step wants before Next; on one page and at Check, all of them
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const wait = this.waits.find(v => ((this.mode === 'page') || (key === 'check') || (v.key === key)));
            return (wait === undefined) ? {ok: true, why: ''} : {ok: false, why: wait.text};
        },
        // What it comes to, a line a step
        lines: function () {
            const is_kept = (this.from === 'kept');
            return [
                {key: 'machine', icon: (this.tile === null) ? ICONS.machine : this.tile.icon, text: (this.remote === '') ? 'No machine yet' : `Runs on ${this.remote}`, note: 'by node, which its agent runs on'},
                {key: 'folder', icon: ICONS.folder, text: is_kept ? 'A folder kept for it' : (this.path || 'No path yet'), note: is_kept ? 'in the agent\'s data/ there' : 'made when it is not there'},
                {key: 'name', icon: ICONS.name, text: this.name || 'No name yet', note: (this.name === '') ? '' : `opens at ${app_host_of(this.name, this.suffix)}`},
            ];
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // Enter in a field: on to the next step, or Make where all of them are on one page
        go_on: function () {
            if (this.mode === 'steps') {
                this.step_go(this.step + 1);
                return;
            }
            this.make();
        },
        make: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                return;
            }
            this.busy = true;
            this.note = '';
            try {
                this.$emit('made', await control_call(`/api/v1/apps/${encodeURIComponent(this.name)}/file-browser`, 'PUT', {remote: this.remote, path: (this.from === 'kept') ? null : this.path}));
            }
            catch (error) {
                this.note = error.message;
                this.busy = false;
            }
        },
    },
};

// The insides of 24x24 stroked svgs
const ICONS = {
    machine: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    name: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
};

export default app_file_browser_add;
