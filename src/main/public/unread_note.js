import page_under from './page_under.js';
import under_trouble from './under_trouble.js';

// What stands where a list, or a page, will be until it is read: that it is on its way, or why
// it could not be read, with Try again. Never that there is nothing: that is not known yet.
//
//     trouble    why it could not be read, or '' while it is on its way
//     reading    what is said while it is on its way: reading… by default
//     card       true for a card of its own, on a page with none around it
//     under      where the pages of what is on the list are in the address (page_under), [] for
//                the page's one list: the address of one of them says why too. null for none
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
    <under-trouble :text="(names_one ? trouble : '')"/>
</div>
`,
    components: {'under-trouble': under_trouble},
    props: {
        trouble: {type: String, required: true},
        reading: {type: String, default: 'reading…'},
        card: {type: Boolean, default: false},
        under: {type: Array, default: null},
    },
    emits: ['again'],
    computed: {
        // Whether the address names something on the list
        names_one: function () {
            return (this.under !== null) && (page_under.at.length > this.under.length) && page_under.holds(this.under);
        },
    },
};

export default unread_note;
