import control_call from './control_call.js';
import form_icons from './form_icons.js';
import machine_tile from './machine_tile.js';
import shared_mount_fields from './shared_mount_fields.js';
import step_frame from './step_frame.js';

// A new shared folder, step by step: its name, the first machine it is mounted on and where.
//
//     tiles         the machines there are, as shared_machine_tiles makes them
//     home_title    what the machine that keeps the folders is called
//
// Emits: made(note), once it is there; note is what was refused of its first mount, or '';
// cancel
const shared_folder_form = {
    template: `
<step-frame title="New shared folder" :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Create" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="create">
    <template #name>
        <div class="sf-field">
            <label for="sf-name">Name</label>
            <input id="sf-name" ref="name" v-model.trim="name" class="sf-mono" placeholder="media" spellcheck="false">
            <p class="sf-hint">a-z 0-9 -</p>
        </div>
    </template>
    <template #where>
        <div class="machine-cards" role="radiogroup" aria-label="Machine">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === remote)" :disabled="item.away" :title="((item.away && (item.why === '')) ? 'offline' : item.why)" @click="remote = item.value"/>
            <button type="button" role="radio" class="machine-card" :class="{on: (remote === '')}" :aria-checked="(remote === '')" @click="remote = ''">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg></span>
                <b>Do not mount</b><span class="muted">mount later</span>
            </button>
        </div>
        <shared-mount-fields v-if="(remote !== '')" v-model:path="path" v-model:mode="access" :remote="remote"/>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="row of check_rows" :key="row.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/>
                <span class="cr-text"><span>{{ row.title }}</span><span class="muted">{{ row.text }}</span></span>
                <button type="button" class="link" @click="step = row.step">Change</button>
            </div>
        </div>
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
        tiles: {type: Array, required: true},
        home_title: {type: String, required: true},
    },
    emits: ['cancel', 'made'],
    data: function () {
        const free = this.tiles.find(v => v.away === false);
        return {name: '', remote: (free === undefined) ? '' : free.value, path: '', access: 'rw', step: 0, mode: 'steps', note: '', busy: false};
    },
    computed: {
        steps: function () {
            return [
                {key: 'name', name: 'Name', answer: this.name},
                {key: 'where', name: 'Machine', answer: (this.remote === '') ? 'not mounted' : this.remote},
                {key: 'check', name: 'Review', answer: ''},
            ];
        },
        check_rows: function () {
            return [
                {key: 'name', step: 0, title: 'Name', icon: form_icons.label, text: this.name || 'no name'},
                {key: 'where', step: 1, title: 'Machine', icon: form_icons.machine, text: (this.remote === '') ? 'not mounted' : `${this.remote}, ${this.path}, ${this.access_words}`},
            ];
        },
        // The same on one page, a value a line: [{key, name, icon, value, mono}]
        sum_rows: function () {
            const out = [
                {key: 'name', name: 'Name', icon: form_icons.label, value: this.name || 'no name', mono: (this.name !== '')},
                {key: 'storage', name: 'Storage', icon: form_icons.lock, value: `${this.home_title}, encrypted`, mono: false},
                {key: 'machine', name: 'Machine', icon: form_icons.machine, value: this.remote || 'not mounted', mono: false},
            ];
            if (this.remote !== '') {
                out.push({key: 'path', name: 'Folder', icon: form_icons.folder, value: this.path || 'none', mono: (this.path !== '')});
                out.push({key: 'mode', name: 'Mode', icon: form_icons.mode, value: this.access_words, mono: false});
            }
            return out;
        },
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const is_page = (this.mode === 'page');
            if ((is_page || (key === 'name')) && (/^[a-z0-9][a-z0-9-]*$/.test(this.name) === false)) {
                return {ok: false, why: 'Name required: a-z 0-9 -'};
            }
            if ((is_page || (key === 'where')) && (this.remote !== '') && (this.path === '')) {
                return {ok: false, why: 'Folder required'};
            }
            return {ok: true, why: ''};
        },
        access_words: function () {
            return (this.access === 'rw') ? 'read-write' : 'read-only';
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // The folder, then its first mount when a machine was picked; a mount refused leaves the
        // folder made, and is said over the list, to be mounted on its page
        create: async function () {
            if (this.step_ok.ok === false) {
                this.note = this.step_ok.why;
                return;
            }
            this.busy = true;
            this.note = '';
            try {
                await control_call('/api/v1/shared-folders/folders', 'POST', {name: this.name});
            }
            catch (error) {
                this.note = error.message;
                this.busy = false;
                return;
            }
            let refused = '';
            if (this.remote !== '') {
                try {
                    await control_call(`/api/v1/shared-folders/folders/${encodeURIComponent(this.name)}/mounts/${encodeURIComponent(this.remote)}`, 'PUT', {path: this.path, mode: this.access});
                }
                catch (error) {
                    refused = `Mount failed on ${this.remote}: ${error.message}`;
                }
            }
            this.$emit('made', refused);
        },
    },
    mounted: function () {
        this.$refs.name.focus({preventScroll: true});
    },
};

export default shared_folder_form;
