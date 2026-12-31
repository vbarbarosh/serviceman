// The end of a row being added to an app's Data tab, where a row that is there has Remove: Add
// keeps it, Cancel takes it away. The row opens in view, the keys in its first field.
//
//     why       why the row cannot be kept as it stands, or '': Add is off while there is one
//     saving    rows are being written, and nothing is pressed meanwhile
//
// Emits: add; cancel
const app_data_acts = {
    template: `
<span class="app-data-acts">
    <button type="button" class="primary" :disabled="((why !== '') || saving)" :title="why" @click="$emit('add')">Add</button>
    <button type="button" :disabled="saving" @click="$emit('cancel')">Cancel</button>
</span>
`,
    props: {
        why: {type: String, required: true},
        saving: {type: Boolean, required: true},
    },
    emits: ['add', 'cancel'],
    mounted: function () {
        const row = this.$el.closest('.app-data-item');
        row.querySelector('select').focus({preventScroll: true});
        row.scrollIntoView({block: 'nearest'});
    },
};

export default app_data_acts;
