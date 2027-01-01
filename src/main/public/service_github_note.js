// The icons a note opens with, by what it says
const ICONS = {
    newer: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    done: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    bad: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/>',
    away: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.3M12 17v.01"/>',
};

// What its button says while what it asked for is on its way, by what it does
const BUSY_WORDS = {update: 'Updating…', look: 'Checking…'};

// The note under a service's head while its repository on GitHub waits for a person: newer commits
// with the press that takes the last one, a press that failed and why, a repository GitHub does not
// show.
//
//     note    what it says and what its button does (service_github_note_said)
//     busy    what its button asked for is on its way
//     waits   why nothing can be taken now, or ''
//
// Emits: act(action), its button pressed: 'update', 'token' or 'look'
const service_github_note = {
    template: `
<div class="card svc-note svc-note-github" :class="('svc-note-' + note.tone)" role="status">
    <svg class="svc-note-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS[note.icon]"/>
    <div class="svc-note-body">
        <b>{{ note.title }}</b>
        <p v-for="text of note.texts" :key="text">{{ text }}</p>
        <pre v-if="(note.lines.length > 0)" ref="lines" class="svc-note-lines">{{ note.lines.join('\\n') }}</pre>
        <p v-if="is_waiting">{{ waits }}</p>
        <p v-if="(note.error !== '')" class="bad" role="alert">Update failed: {{ note.error }}</p>
    </div>
    <button v-if="(note.action !== '')" type="button" :class="{primary: note.is_first}" :disabled="(busy || is_waiting)" :data-words="words" @click="$emit('act', note.action)"><span v-if="busy" class="spin"/>{{ busy ? BUSY_WORDS[note.action] : note.label }}</button>
</div>
`,
    props: {
        note: {type: Object, required: true},
        busy: {type: Boolean, default: false},
        waits: {type: String, default: ''},
    },
    emits: ['act'],
    data: function () {
        return {BUSY_WORDS, ICONS};
    },
    computed: {
        // Every word its button may show, for its width to hold them all
        words: function () {
            return [this.note.label, BUSY_WORDS[this.note.action]].filter(Boolean).map(v => v.replaceAll(' ', '\u00a0')).join(' ');
        },
        is_waiting: function () {
            return (this.note.action === 'update') && (this.waits !== '');
        },
    },
    methods: {
        // What went wrong is most often in the last lines
        lines_end: function () {
            const {lines} = this.$refs;
            if ((lines !== undefined) && (lines !== null)) {
                lines.scrollTop = lines.scrollHeight;
            }
        },
    },
    mounted: function () {
        this.lines_end();
    },
    updated: function () {
        this.lines_end();
    },
};

export default service_github_note;
