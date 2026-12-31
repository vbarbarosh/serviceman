import plural from './plural.js';

// The bar of a page of fields that are saved together: what is changed and not saved yet, and the buttons
// that save it or put it back (the slot). It comes with the first change, over what is under it, and stays at
// the foot of the window; its room at the end of the page is there all along, so that nothing moves as it
// comes and goes. A press on its buttons leaves the cursor in its field: what is said there once the field is
// left would move them from under the press.
//
//     changes    a change each, in a few words
//     saving     whether they are on their way
//     saved      what is said once they are saved, '' for nothing
//     note       what went wrong, bad, or what is to be known; '' for nothing
//     warns      what Save takes away; '' for nothing
const changes_bar = {
    template: `
<div class="svc-set-foot">
<transition name="svc-bar">
<div v-if="((changes.length > 0) || saving || (note !== '') || (saved !== ''))" class="svc-set-bar">
    <div class="svc-foot-says" role="status">
        <p v-if="(changes.length > 0)" class="svc-foot-change"><b>{{ plural(changes.length, '# change', '# changes') }}:</b> <code v-for="item of changes.slice(0, 3)" :key="item">{{ item }}</code><span v-if="(changes.length > 3)">and {{ changes.length - 3 }} more</span></p>
        <p v-if="(saved !== '')" class="svc-set-saved"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>{{ saved }}</p>
        <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
        <p v-if="((changes.length > 0) && (warns !== ''))" class="svc-foot-warn">{{ warns }}</p>
    </div>
    <div v-if="(changes.length > 0)" class="svc-foot-acts" @mousedown.prevent><slot/></div>
</div>
</transition>
</div>
`,
    props: {
        changes: {type: Array, required: true},
        saving: {type: Boolean, required: true},
        saved: {type: String, required: true},
        note: {type: String, required: true},
        bad: {type: Boolean, required: true},
        warns: {type: String, default: ''},
    },
    methods: {
        plural,
    },
};

export default changes_bar;
