import CATEGORIES from './categories.js';

const BOOK_ICON = CATEGORIES.find(v => (v.key === 'docs')).icon;

// The book in a section's head: a press opens the section's topic in Documentation, and Back
// leads out of it again (docs_follow). A link, so ctrl or the middle button opens it in a tab of
// its own, as any other.
const doc_link = {
    template: `
<a class="doc-link" :href="href" :title="said" :aria-label="said" :target="(apart ? '_blank' : null)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="BOOK_ICON"/></a>
`,
    props: {
        // The section whose topic it opens, a key of CATEGORIES
        topic: {type: String, required: true},
        // The page holds something typed and not saved yet, which leaving it would lose: the
        // topic opens in a tab of its own
        apart: {type: Boolean, default: false},
    },
    data: function () {
        return {BOOK_ICON};
    },
    computed: {
        href: function () {
            return `/docs/${this.topic}`;
        },
        said: function () {
            const name = CATEGORIES.find(v => (v.key === this.topic)).name;
            return this.apart ? `Documentation: ${name}, in a new tab: what you typed here is not saved yet` : `Documentation: ${name}`;
        },
    },
};

export default doc_link;
