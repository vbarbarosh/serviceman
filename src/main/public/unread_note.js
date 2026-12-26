// What stands where a list, or a page, will be until it is read: that it is on its way, or why
// it could not be read, with Try again. Never that there is nothing: that is not known yet.
//
//     trouble    why it could not be read, or '' while it is on its way
//     reading    what is said while it is on its way: reading… by default
//     card       true for a card of its own, on a page with none around it
//
// Emits: again
const unread_note = {
    template: `
<div class="unread-note" :class="{card}">
    <span v-if="(trouble === '')" class="muted"><span class="spin"/>{{ reading }}</span>
    <template v-else>
        <span class="bad" role="alert">{{ trouble }}</span>
        <button type="button" @click="$emit('again')">Try again</button>
    </template>
</div>
`,
    props: {
        trouble: {type: String, required: true},
        reading: {type: String, default: 'reading…'},
        card: {type: Boolean, default: false},
    },
    emits: ['again'],
};

export default unread_note;
