import data_ask from './data_ask.js';
import data_row_read from './data_row_read.js';
import mongo_text_of from './mongo_text_of.js';
import sql_text_of from './sql_text_of.js';
import step_frame from '../../step_frame.js';

const TABLE_ICON = '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 10h18M9 4v16"/>';
const PEN_ICON = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>';
const EMPTY = '{\n    \n}';

// A row of a table, or a document of a collection, typed whole: a new one, or one there is, read
// again as it is now and saved against it, the fields or the columns changed alone and never over
// another hand's change to them, which is said, with a way to read it as it is since.
//
// Props
//     base        the module's API, as the host mounts it
//     collection  the table or the collection it goes to
//     words       its engine's words (data_browser)
//     title       what it is, for its box: New row, Edit id = 7
//     id          the key of the one edited; undefined for a new one
//
// Emits: done(answer), what the API answered; cancel
const data_row_form = {
    template: `
<step-frame :says="('A ' + words.item + ' of ' + collection)" :steps="steps" :step="0" mode="page" :switchable="false" :can_create="can_type" :busy="busy" busy_label="Saving…" :create_label="(is_new ? ('Add the ' + words.item) : 'Save')" @cancel="$emit('cancel')" @create="save">
    <template #text>
        <div class="sf-field">
            <textarea ref="text" class="dbr-row-text" :value="text" :aria-label="title" :disabled="(busy || (can_type === false))" spellcheck="false" autocomplete="off" autocapitalize="off" @input="text = $event.target.value" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save"/>
            <p v-if="(error !== '')" class="bad dbr-error" role="alert">{{ error }} <button v-if="can_read_again" type="button" class="link" :disabled="(busy || reading)" title="Reads it as it is now, in place of what is typed here" @click="read">Read it as it is now</button></p>
            <p class="sf-hint">{{ hint }}</p>
        </div>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.icon" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}</span></p>
    </template>
    <template #note>
        <span class="muted">Ctrl+Enter {{ is_new ? 'adds' : 'saves' }} it too</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    props: {
        base: {type: String, required: true},
        collection: {type: String, required: true},
        words: {type: Object, required: true},
        title: {type: String, required: true},
        id: {type: null, default: undefined},
    },
    emits: ['cancel', 'done'],
    data: function () {
        // text: what is typed, null until what it starts from is read; was: the one edited as it
        // was read, what the save is held against; reading: that is being read; changed: another
        // hand changed it since; filled: the columns a SQL table fills itself, for a new row
        return {text: null, was: undefined, reading: false, busy: false, error: '', changed: false, filled: []};
    },
    computed: {
        is_new: function () {
            return (this.id === undefined);
        },
        steps: function () {
            return [{key: 'text', name: this.words.Item, question: 'What does it hold?', says: '', answer: ''}];
        },
        can_type: function () {
            return (this.text !== null) && (this.reading === false);
        },
        // Read again: what could not be read, or what another hand changed since it was
        can_read_again: function () {
            return (this.text === null) || this.changed;
        },
        // What is typed: the shell's words, or a SQL row's JSON
        hint: function () {
            if (this.words.sql === false) {
                return 'Typed as the shell types it: ObjectId(\'…\'), ISODate(\'…\'), NumberLong(\'…\').';
            }
            if (this.is_new) {
                return 'A JSON object of the columns to set, null for NULL.';
            }
            return `Each value as this page reads it: a date as its text, binary data as ${this.words.bytes}, null for NULL.`;
        },
        // What is written, and where
        lines: function () {
            const written = {icon: TABLE_ICON, text: `${this.is_new ? 'A' : 'The'} ${this.words.item} in ${this.collection}`};
            const said = this.is_new ? this.filled_said : `Only the ${this.words.fields_label.toLowerCase()} you change${this.words.sql ? '' : '; one left out is taken out'}`;
            return (said === '') ? [written] : [written, {icon: PEN_ICON, text: said}];
        },
        // The columns a new SQL row takes from its table when they are left out
        filled_said: function () {
            if (this.words.sql === false) {
                return '';
            }
            if (this.filled.length === 0) {
                return 'The columns left out take their defaults';
            }
            return `${this.filled.join(', ')}: ${(this.filled.length === 1) ? 'its default' : 'their defaults'}`;
        },
    },
    mounted: function () {
        this.read();
    },
    methods: {
        // What the text starts from: a new SQL row's columns its table does not fill itself, each
        // null; the one edited, whole, as it is now, in place of what is typed, which stays when
        // it cannot be read
        read: async function () {
            this.reading = true;
            this.error = '';
            try {
                if (this.is_new) {
                    await this.new_read();
                }
                else {
                    await this.edited_read();
                }
                this.changed = false;
            }
            catch (error) {
                this.error = error.message;
            }
            this.reading = false;
            this.text_focus();
        },
        new_read: async function () {
            if (this.words.sql === false) {
                this.text = EMPTY;
                return;
            }
            const table = await data_ask(this.base, 'GET', `document?${new URLSearchParams({collection: this.collection})}`);
            const names = table.columns.filter(v => (table.filled.includes(v) === false));
            this.filled = table.filled;
            this.text = (names.length === 0) ? EMPTY : sql_text_of(new Map(names.map(v => [v, null])), true);
        },
        edited_read: async function () {
            const found = await data_row_read(this.base, this.collection, this.words.sql ? JSON.stringify(this.id) : mongo_text_of(this.id, false));
            if (found === null) {
                throw new Error('It is not there any more: deleted, or its key changed, since it was read.');
            }
            this.was = this.words.sql ? sql_text_of(new Map(found.columns.map(v => [v, found.item[v]])), true) : mongo_text_of(found.item, true);
            this.text = this.was;
        },
        save: async function () {
            if (this.busy || (this.can_type === false)) {
                return;
            }
            this.busy = true;
            this.error = '';
            this.changed = false;
            try {
                const body = this.is_new ? {collection: this.collection, document: this.text} : {collection: this.collection, id: this.id, document: this.text, was: this.was};
                this.$emit('done', await data_ask(this.base, 'POST', this.is_new ? 'documents' : 'documents/replace', body));
            }
            catch (error) {
                this.busy = false;
                this.error = error.message;
                this.changed = (error.answer !== undefined) && Array.isArray(error.answer.changed);
                this.text_focus();
            }
        },
        // The text takes the keys once it can be typed in
        text_focus: async function () {
            await this.$nextTick();
            if (this.$refs.text && (this.$refs.text.disabled === false)) {
                this.$refs.text.focus({preventScroll: true});
            }
        },
    },
};

export default data_row_form;
