import CATEGORIES from './categories.js';
import doc_link from './doc_link.js';

// The head of a category's page, in the bar on top, after its name there (crumbs_bar): how many
// it lists, the book that opens its topic in Documentation, one line of what the page is, cut
// where the room ends, and at the right its actions, the primary last. Nothing of the page under
// it is taken by a head. What more there is to say, how it works and how to use it, is said in
// Documentation, never on the page itself.
//
//     slots   acts: the page's buttons; state: a chip in place of the count
const page_head = {
    template: `
<Teleport defer to="#bar-item">
    <span v-if="(count !== null)" class="page-head-count">{{ count }}</span>
    <slot name="state"/>
    <doc-link v-if="(category !== 'docs')" :topic="category" :apart="doc_apart"/>
    <p class="page-head-says" :title="line">{{ line }}</p>
    <div v-if="$slots.acts" class="bar-acts"><slot name="acts"/></div>
</Teleport>
`,
    components: {'doc-link': doc_link},
    props: {
        // A key of CATEGORIES: its line, and the topic its book opens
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
            const says = (this.says === '') ? `${CATEGORIES.find(v => v.key === this.category).says}.` : this.says;
            return (this.more === '') ? says : `${says} ${this.more}`;
        },
    },
};

export default page_head;
