import CATEGORIES, {HOME} from './categories.js';
import doc_link from './doc_link.js';
import head_fill from './head_fill.js';

// What a category's page fills in of the head on top (page_top), after its name there: how many it
// lists, the book that opens its topic in Documentation, its actions, the primary first, and under
// them one line of what the page is, cut where the room ends. Nothing of the page under it is taken
// by a head. What more there is to say, how it works and how to use it, is said in Documentation,
// never on the page itself.
//
//     slots   acts: the page's buttons; state: a chip in place of the count
const page_head = {
    template: `
<head-fill :says="line">
    <template #state>
        <span v-if="(count !== null)" class="page-head-count">{{ count }}</span>
        <slot name="state"/>
    </template>
    <template #acts>
        <slot name="acts"/>
        <doc-link v-if="(['docs', 'home'].includes(category) === false)" :topic="category" :apart="doc_apart"/>
    </template>
</head-fill>
`,
    components: {'doc-link': doc_link, 'head-fill': head_fill},
    props: {
        // A key of CATEGORIES, or 'home': its line, and the topic its book opens
        category: {type: String, required: true},
        // The chip beside the name; null for none
        count: {type: [Number, String], default: null},
        // The line of a page under the category, not of the category itself (Updates under
        // Remotes); '' for the category's
        says: {type: String, default: ''},
        // A sentence after the line, for this page alone: what to do on it, as the menus' line
        // never says (Map: Point at anything…); '' for none
        more: {type: String, default: ''},
        // The page holds something typed and not saved yet: its book opens a tab of its own
        doc_apart: {type: Boolean, default: false},
    },
    computed: {
        line: function () {
            const page = CATEGORIES.find(v => v.key === this.category) || HOME;
            const says = (this.says === '') ? `${page.says}.` : this.says;
            return (this.more === '') ? says : `${says} ${this.more}`;
        },
    },
};

export default page_head;
