import control_call from './control_call.js';
import copy_progress from 'file_manager/copy_progress.js';
import service_move_said from './service_move_said.js';

const WARN_ICON = '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/>';
const MOVE_ICON = '<rect x="2.5" y="4" width="8" height="7" rx="1.5"/><rect x="13.5" y="13" width="8" height="7" rx="1.5"/><path d="M14.5 7.5H18V10M9.5 16.5H6V14"/>';
const ICONS = {
    back: '<path d="M9 7l-5 5 5 5M4 12h16"/>',
    failed: WARN_ICON,
    going: MOVE_ICON,
    left: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    moved: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};

// The notes under a service's head about its moves to other machines (service_move_said), each with
// what can be done about it: the one it is on, with its files on their way, may be stopped; one that
// did not go through, tried again; and what a move left on a machine is deleted there, asked first,
// or left there and said no more.
//
//     view      the service as the status has it
//     remotes   the machines' views, as the status has them
//
// Emits: again(machine), a move there is to be tried again; changed, once serviceman did what was
// asked, for the status to be read
const service_move_notes = {
    template: `
<div v-if="(notes.length > 0)" class="svc-moves">
    <div v-for="note of notes" :key="(note.kind + ':' + note.machine)" class="card svc-note" :class="('svc-note-' + (is_asking(note) ? 'busy' : note.tone))" role="status">
        <svg class="svc-note-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="(is_asking(note) ? WARN_ICON : ICONS[note.icon])"/>
        <div class="svc-note-body">
            <b>{{ (is_asking(note) ? 'Delete files?' : note.title) }}</b>
            <p v-for="text of (is_asking(note) ? ['On ' + note.machine + '. No copy is kept'] : note.texts)" :key="text">{{ text }}</p>
            <ol v-if="(note.steps.length > 0)" class="svc-steps">
                <li v-for="step of note.steps" :key="step.text" :class="step.state">
                    <span v-if="(step.state === 'now')" class="spin"/>
                    <span v-else class="svc-step-mark">{{ ((step.state === 'done') ? '✓' : '·') }}</span>
                    <div>
                        <span class="svc-step-text">{{ step.text }} <span v-if="(step.said !== '')" class="muted">{{ step.said }}</span></span>
                        <div v-if="(step.waits !== '')" class="svc-step-text muted">{{ step.waits }}</div>
                        <copy-progress v-if="(step.copy !== null)" :copy="step.copy"/>
                        <pre v-if="(step.lines.length > 0)" class="svc-note-lines">{{ step.lines.join('\\n') }}</pre>
                    </div>
                </li>
            </ol>
            <ul v-if="(note.paths.length > 0)" class="svc-note-paths">
                <li v-for="full of note.paths" :key="full"><code>{{ full }}</code></li>
                <li v-if="(note.paths_more > 0)">+{{ note.paths_more }}</li>
            </ul>
            <pre v-if="(note.lines.length > 0)" class="svc-note-lines">{{ note.lines.join('\\n') }}</pre>
            <p v-if="((error !== '') && (error_at === note.kind + note.machine))" class="bad" role="alert">{{ error }}</p>
        </div>
        <div v-if="(note.kind !== 'back')" class="svc-note-acts">
            <button v-if="(note.kind === 'going')" type="button" :disabled="(busy || view.move.going.stopped)" data-words="Cancel Cancelling…" @click="click_stop(note)">{{ ((busy || view.move.going.stopped) ? 'Cancelling…' : 'Cancel') }}</button>
            <button v-else-if="(note.kind === 'moved')" type="button" :disabled="busy" @click="click_close(note)">Close</button>
            <template v-else-if="(note.kind === 'failed')">
                <button type="button" @click="$emit('again', view.move.ended.to)">Retry</button>
                <button type="button" :disabled="busy" @click="click_close(note)">Close</button>
            </template>
            <template v-else-if="is_asking(note)">
                <button type="button" class="danger" :disabled="busy" data-words="Delete Deleting…" @click="click_delete(note, $event)"><span v-if="busy" class="spin"/>{{ (busy ? 'Deleting…' : 'Delete') }}</button>
                <button type="button" :disabled="busy" @click="asking = ''">Cancel</button>
            </template>
            <template v-else>
                <button type="button" :disabled="(busy || (note.can_delete === false))" @click="click_ask(note)">Delete…</button>
                <button type="button" :disabled="busy" @click="click_keep(note)">Keep</button>
            </template>
        </div>
    </div>
</div>
`,
    components: {'copy-progress': copy_progress},
    props: {
        view: {type: Object, required: true},
        remotes: {type: Array, required: true},
    },
    emits: ['again', 'changed'],
    data: function () {
        // asking: the machine whose files are asked about before they are deleted, '' for none;
        // error: why the last thing asked was not done, under the note it was asked in (error_at)
        return {ICONS, WARN_ICON, asking: '', busy: false, error: '', error_at: ''};
    },
    computed: {
        notes: function () {
            return ((this.view.move === undefined) || (this.view.move === null)) ? [] : service_move_said(this.view, this.remotes);
        },
        address: function () {
            return `/api/v1/services/${encodeURIComponent(this.view.name)}/move`;
        },
    },
    watch: {
        // What is asked here is asked of one service: the page walks between them
        'view.name': function () {
            Object.assign(this, {asking: '', error: '', error_at: ''});
        },
    },
    methods: {
        is_asking: function (note) {
            return (note.kind === 'left') && (note.machine === this.asking);
        },
        click_ask: function (note) {
            this.asking = note.machine;
            this.error = '';
        },
        click_stop: function (note) {
            return this.call(note, this.address, 'DELETE');
        },
        click_close: function (note) {
            return this.call(note, this.address, 'DELETE');
        },
        click_keep: function (note) {
            return this.call(note, `${this.address}/left`, 'POST', {machine: note.machine, delete: false});
        },
        // It stands where the button before it stood, under the pointer: the second click of a double
        // one there is no yes
        click_delete: async function (note, event) {
            if (event.detail > 1) {
                return;
            }
            await this.call(note, `${this.address}/left`, 'POST', {machine: note.machine, delete: true});
            this.asking = '';
        },
        call: async function (note, url, method, body) {
            this.busy = true;
            this.error = '';
            try {
                await control_call(url, method, body);
                this.$emit('changed');
            }
            catch (error) {
                this.error = `Failed: ${error.message}`;
                this.error_at = note.kind + note.machine;
            }
            finally {
                this.busy = false;
            }
        },
    },
};

export default service_move_notes;
