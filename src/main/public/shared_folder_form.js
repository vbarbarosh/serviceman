import control_call from './control_call.js';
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
<step-frame says="The same files on every machine that mounts it, encrypted before they leave one." :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Create folder" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="create">
    <template #name>
        <div class="sf-field">
            <label for="sf-name">Name</label>
            <input id="sf-name" ref="name" v-model.trim="name" class="sf-mono" placeholder="media" spellcheck="false">
            <p class="sf-hint">small letters, digits and hyphens</p>
        </div>
    </template>
    <template #where>
        <div class="machine-cards" role="radiogroup" aria-label="The first machine it is mounted on">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === remote)" :disabled="item.away" :title="((item.away && (item.why === '')) ? 'offline' : item.why)" @click="remote = item.value"/>
            <button type="button" role="radio" class="machine-card" :class="{on: (remote === '')}" :aria-checked="(remote === '')" @click="remote = ''">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg></span>
                <b>Not mounted yet</b><span class="muted">mount it later, on its page</span>
            </button>
        </div>
        <shared-mount-fields v-if="(remote !== '')" v-model:path="path" v-model:mode="access" :remote="remote"/>
    </template>
    <template #check>
        <div class="check-rows">
            <div class="check-row"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span class="cr-text"><span class="mono">{{ name }}</span><span class="muted">kept encrypted in the home, on {{ home_title }}</span></span><button type="button" class="link" @click="step = 0">Change</button></div>
            <div class="check-row"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/></svg><span class="cr-text"><span>{{ (remote === '') ? 'Not mounted yet' : ('Mounted on ' + remote) }}</span><span v-if="(remote !== '')" class="muted">{{ path || '…' }}, {{ access_words }}</span></span><button type="button" class="link" @click="step = 1">Change</button></div>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span class="mono">{{ name || 'no name yet' }}</span></p>
        <p class="sum-line"><span>kept encrypted in the home, on {{ home_title }}</span></p>
        <p class="sum-line"><span>{{ (remote === '') ? 'not mounted yet' : (remote + ' · ' + (path || '…') + ', ' + access_words) }}</span></p>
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
                {key: 'name', name: 'Name', question: 'What is it called?', says: `Its files are kept encrypted in the home, on ${this.home_title}.`, answer: this.name},
                {key: 'where', name: 'Where it lives', question: 'Which machine has it first?', says: 'Every machine that mounts it sees the same folder.', answer: (this.remote === '') ? 'not mounted yet' : this.remote},
                {key: 'check', name: 'Check', question: 'Check, then create', says: '', answer: ''},
            ];
        },
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const is_page = (this.mode === 'page');
            if ((is_page || (key === 'name')) && (/^[a-z0-9][a-z0-9-]*$/.test(this.name) === false)) {
                return {ok: false, why: 'A name of small letters, digits and hyphens first'};
            }
            if ((is_page || (key === 'where')) && (this.remote !== '') && (this.path === '')) {
                return {ok: false, why: 'Its folder on that machine first'};
            }
            return {ok: true, why: ''};
        },
        access_words: function () {
            return (this.access === 'rw') ? 'read and write' : 'read only';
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
                    refused = `${this.name} is made, and not mounted on ${this.remote}: ${error.message}`;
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
