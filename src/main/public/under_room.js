// Where what is open under a page's list is drawn, in the list's place (#page-under): under_page
// puts a thing's page or a form in it. Until something is, it says the page is being read, after
// a moment, so a page that opens at once never flashes it; and a thing that is not on its list
// any more, an address of none, or a list that could not be read, is said with the way back.
//
//     shown      whether something is open
//     lost       whether what is open is not on its list
//     trouble    why its list could not be read, or ''
//     list       the list's name, for the way back: Tokens, Processes
//
// Emits: back
const under_room = {
    template: `
<div v-show="shown" id="page-under">
    <article v-if="shown" class="list under-wait">
        <div v-if="(lost || (trouble !== ''))" class="card under-lost">
            <p v-if="(trouble !== '')" class="bad">{{ trouble }}</p>
            <p v-else>It is not in {{ list }} any more, or never was.</p>
            <button type="button" @click="$emit('back')">Back to {{ list }}</button>
        </div>
        <p v-else class="muted under-reading"><span class="spin"/>reading…</p>
    </article>
</div>
`,
    props: {
        shown: {type: Boolean, required: true},
        lost: {type: Boolean, required: true},
        trouble: {type: String, default: ''},
        list: {type: String, required: true},
    },
    emits: ['back'],
};

export default under_room;
