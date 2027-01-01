import CATEGORIES from './categories.js';
import doc_link from './doc_link.js';

// The head of a category's page, as the kit draws it: the category's icon in a tile, its name
// and a chip with its count, the book that opens its topic in Documentation, a few words of what
// the page is where its name is not enough, and its actions on the right, the primary last. What
// more there is to say, how it works and how to use it, is said there, never on the page itself.
//
//     slots   acts: the page's buttons; state: a chip in place of the count; says: the line, for
//             a page whose line has more than words (Updates: its commands in mono)
const page_head = {
    template: `
<div class="page-head">
    <span class="page-head-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="((icon === '') ? item.icon : icon)"/></span>
    <div class="page-head-text">
        <div class="page-head-name">
            <h1>{{ ((title === '') ? item.name : title) }}<span v-if="(count !== null)" class="page-head-count">{{ count }}</span><slot name="state"/></h1>
            <doc-link v-if="(category !== 'docs')" :topic="category" :apart="doc_apart"/>
        </div>
        <p v-if="((says !== '') || ($slots.says !== undefined))" class="page-head-says"><slot name="says">{{ says }}</slot></p>
    </div>
    <div v-if="$slots.acts" class="page-head-acts"><slot name="acts"/></div>
</div>
`,
    components: {'doc-link': doc_link},
    props: {
        // A key of CATEGORIES: its name, icon and line, and the topic its book opens
        category: {type: String, required: true},
        // The chip beside the name; null for none
        count: {type: [Number, String], default: null},
        // More words after the line, for this page alone, which the menus' line never says (Map:
        // Hover: links…); '' for none
        more: {type: String, default: ''},
        // A page under the category, not the category itself (Updates under Remotes): its own
        // name and icon (the inside of a 24x24 stroked svg); '' for the category's
        title: {type: String, default: ''},
        icon: {type: String, default: ''},
        // The page holds something typed and not saved yet: its book opens a tab of its own
        doc_apart: {type: Boolean, default: false},
    },
    computed: {
        item: function () {
            return CATEGORIES.find(v => v.key === this.category);
        },
        // The line under the name, and this page's words after it; '' for no line
        says: function () {
            return [this.item.says, this.more].filter(v => v !== '').join('. ');
        },
    },
};

export default page_head;
