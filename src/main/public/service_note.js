import copy_progress from 'file_manager/copy_progress.js';
import service_note_said from './service_note_said.js';
import service_port_use from './service_port_use.js';

// The icons a note opens with, by what it says
const ICONS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    bad: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/>',
    again: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/>',
    away: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M3 3l18 18"/>',
};

// One note under a service's head, when how it stands wants a word: why, and the way to its logs
// or its machine (service_note_said). One that nothing answers where it was told to, and that
// listens somewhere else, says where, with a button that puts that port in its settings: a plain
// one while it starts, as an app may open another port before its own. Start and Stop stay in the
// head.
//
//     view      the service as the status has it
//     machine   the machine it runs on as the status has it, or null
//     lines_below    whether its lines stand right under the note
//     fields_below    whether the fields of its Settings do
const service_note = {
    template: `
<div v-if="(note !== null)" class="card svc-note" :class="('svc-note-' + note.tone)" role="status">
    <svg class="svc-note-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="icons[note.icon]"/>
    <div class="svc-note-body">
        <b>{{ note.title }}</b>
        <p>{{ note.text }}</p>
        <div v-if="(note.progress !== null)" class="meter"><i :style="{width: (Math.round(note.progress*100) + '%')}"/></div>
        <copy-progress v-if="((view.copy !== null) && (view.copy !== undefined))" :copy="view.copy"/>
        <pre v-if="(note.lines.length > 0)" class="svc-note-lines">{{ note.lines.join('\\n') }}</pre>
        <div v-if="((note.ports !== undefined) && (note.ports.length > 0))" class="svc-note-ports">
            <button v-for="port of note.ports" :key="port" type="button" :class="{primary: ((view.phase === 'failed') && (note.ports.length === 1))}" :disabled="port_busy" :title="port_title(port)" @click="port_use(port)">Use port {{ port }}</button>
        </div>
        <p v-if="(port_error !== '')" class="bad" role="alert">{{ port_error }}</p>
    </div>
    <button v-if="(note.action === 'logs')" type="button" @click="$emit('logs')">All logs</button>
    <button v-else-if="(note.action === 'machine')" type="button" @click="$emit('machine', machine.name)">See {{ machine.name }}</button>
</div>
`,
    components: {'copy-progress': copy_progress},
    props: {
        view: {type: Object, required: true},
        machine: {type: Object, default: null},
        lines_below: {type: Boolean, default: false},
        fields_below: {type: Boolean, default: false},
    },
    emits: ['logs', 'machine'],
    data: function () {
        return {icons: ICONS, port_busy: false, port_error: ''};
    },
    computed: {
        note: function () {
            return service_note_said(this.view, this.machine, Date.now(), {lines_below: this.lines_below, fields_below: this.fields_below});
        },
    },
    methods: {
        port_title: function (port) {
            const compose = (this.view.type === 'docker') && (this.view.image === null);
            return `Puts ${port} in place of ${this.view.publish.port} in its ${compose ? 'compose file and its settings' : 'settings'}, and starts it again`;
        },
        port_use: async function (port) {
            this.port_busy = true;
            this.port_error = '';
            try {
                await service_port_use(this.view, port);
            }
            catch (error) {
                this.port_error = `Port ${port} was not taken: ${error.message}`;
            }
            finally {
                this.port_busy = false;
            }
        },
    },
};

export default service_note;
