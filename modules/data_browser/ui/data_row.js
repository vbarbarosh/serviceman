import data_ask from './data_ask.js';
import mongo_text_of from './mongo_text_of.js';
import sql_text_of from './sql_text_of.js';
import to_clipboard from '../../to_clipboard.js';
import under_page from '../../under_page.js';

// One row of a table, or one document of a collection, on a page of its own, a level under the
// list: what it is called and the table it is of, then the whole of it as its engine writes it.
// At its head ‹ › to the rows beside it on the list's page, Copy, and, for one that can be
// changed, Edit and Delete; a deletion is asked there before it is done.
//
// Props
//     base        the module's API, as the host mounts it
//     offline     the database's machine is away: nothing is changed
//     collection  the table or the collection it is of
//     words       its engine's words (data_browser)
//     row         {step, id, name, item, columns}: its step in the address, its key, undefined
//                 for one with none, what it is called, its values, and a SQL row's columns
//     line        what is said under its name: the table, and where on the list it is
//     note        why it has no Edit, or what went wrong; '' for nothing to say
//     said        what its last change did, or ''
//     changeable  whether it has Edit and Delete
//     beside      {before, after}: whether the list's page has a row on each side of it; null for
//                 one that page has not
//
// Emits: go(-1 or 1), the row beside it; edit; deleted(answer), what the API answered
const data_row = {
    template: `
<under-page :at="[row.step]" :name="row.name">
    <div class="item-card dt-page dbr-row">
        <div class="item-top">
            <h1 class="item-what dt-page-name">
                <span class="dt-name-text">
                    <span class="dt-name-main mono" :title="row.name">{{ row.name }}</span>
                    <span class="dt-name-line">{{ line }}</span>
                </span>
            </h1>
            <span class="item-acts">
                <span v-if="(deleting !== null)" class="dt-confirm" role="alert">
                    <span>Delete this {{ words.item }} from {{ collection }}? It goes for good.</span>
                    <span v-if="(deleting.error !== '')" class="bad">{{ deleting.error }}</span>
                    <button type="button" class="danger" :disabled="(deleting.busy || offline)" :title="away_said" @click="click_delete_yes">Delete</button>
                    <button ref="cancel" type="button" :disabled="deleting.busy" @click="click_delete_no">Cancel</button>
                </span>
                <template v-else>
                    <template v-if="(beside !== null)">
                        <button type="button" :disabled="(beside.before === false)" :title="('The ' + words.item + ' before')" :aria-label="('The ' + words.item + ' before')" @click="$emit('go', -1)">‹</button>
                        <button type="button" :disabled="(beside.after === false)" :title="('The next ' + words.item)" :aria-label="('The next ' + words.item)" @click="$emit('go', 1)">›</button>
                    </template>
                    <button type="button" @click="click_copy">{{ copied ? 'Copied' : 'Copy' }}</button>
                    <template v-if="changeable">
                        <button type="button" :disabled="offline" :title="away_said" @click="$emit('edit')">Edit</button>
                        <button ref="delete" type="button" :disabled="offline" :title="away_said" @click="click_delete">Delete</button>
                    </template>
                </template>
            </span>
        </div>
        <p v-if="(said !== '')" class="dbr-row-note dbr-said" role="status">{{ said }}</p>
        <p v-if="(note !== '')" class="dbr-row-note muted">{{ note }}</p>
        <pre class="dbr-json" tabindex="0">{{ text }}</pre>
    </div>
</under-page>
`,
    components: {'under-page': under_page},
    props: {
        base: {type: String, required: true},
        offline: {type: Boolean, required: true},
        collection: {type: String, required: true},
        words: {type: Object, required: true},
        row: {type: Object, required: true},
        line: {type: String, required: true},
        note: {type: String, default: ''},
        said: {type: String, default: ''},
        changeable: {type: Boolean, required: true},
        beside: {type: Object, default: null},
    },
    emits: ['deleted', 'edit', 'go'],
    data: function () {
        // deleting: Delete asked, {busy, error}, null while it is not; copied: Copy put this row
        // on the clipboard
        return {deleting: null, copied: false};
    },
    computed: {
        // A document as the shell writes it; a row as its JSON, its columns in their order, which
        // its object does not keep for a name that is a number
        text: function () {
            const {columns, item} = this.row;
            return this.words.sql ? sql_text_of(new Map(columns.map(v => [v, item[v]])), true) : mongo_text_of(item, true);
        },
        away_said: function () {
            return this.offline ? 'Its machine is offline' : null;
        },
    },
    watch: {
        // Another row than the one a question was asked of, or the same with other values
        row: function () {
            this.deleting = null;
            this.copied = false;
        },
    },
    methods: {
        click_copy: async function () {
            this.copied = await to_clipboard(this.text);
        },
        // Cancel takes the keys, and gives them back to Delete
        click_delete: function () {
            this.deleting = {busy: false, error: ''};
            this.ref_focus('cancel');
        },
        click_delete_no: function () {
            this.deleting = null;
            this.ref_focus('delete');
        },
        click_delete_yes: async function () {
            const deleting = this.deleting;
            deleting.busy = true;
            deleting.error = '';
            try {
                this.$emit('deleted', await data_ask(this.base, 'POST', 'documents/delete', {collection: this.collection, id: this.row.id}));
            }
            catch (error) {
                deleting.busy = false;
                deleting.error = error.message;
                this.ref_focus('cancel');
            }
        },
        ref_focus: async function (ref) {
            await this.$nextTick();
            if (this.$refs[ref]) {
                this.$refs[ref].focus({preventScroll: true});
            }
        },
    },
};

export default data_row;
