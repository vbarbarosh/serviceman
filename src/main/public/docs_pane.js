import CATEGORIES from './categories.js';
import doc_page from './doc_page.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import under_page from './under_page.js';

// A sheet of paper, the mark of a doc that is not the topic of a section
const SHEET_ICON = '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14 3v5h5"/><path d="M9.5 12.5h6M9.5 16.5h6"/>';

// Documentation: what each section is, how it works and how to use it, a topic each, in the
// order Home lists them in, then the longer docs they lead to, every one drawn from the files of
// docs/ (doc_read). The book in a section's head opens its topic here, /docs/tokens, over this
// list; a doc README.md lists has an address of two steps, /docs/reference/config.
const docs_pane = {
    template: `
<article id="detail" class="list docs">
    <page-head category="docs"/>
    <section v-for="shelf of shelves" :key="shelf.name" class="card">
        <div class="card-head"><h2>{{ shelf.name }}</h2></div>
        <div class="docs-cells">
            <a v-for="item of shelf.items" :key="item.at" class="docs-cell" :href="item.href">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="item.icon"/>
                <span class="docs-cell-text"><b>{{ item.name }}</b><span class="docs-cell-says">{{ item.says }}</span></span>
            </a>
        </div>
    </section>
    <p v-if="(list_trouble !== '')" class="bad">The longer docs could not be listed: {{ list_trouble }}</p>
    <under-page v-if="(at !== '')" :at="steps" :name="name" :lost="lost" :trouble="trouble">
        <p v-if="(doc === null)" class="muted under-reading"><span class="spin"/>reading…</p>
        <doc-page v-else :doc="doc" :shelves="shelves" @pick="$emit('pick', $event)"/>
    </under-page>
</article>
`,
    components: {'doc-page': doc_page, 'page-head': page_head, 'under-page': under_page},
    emits: ['pick'],
    data: function () {
        return {
            // README.md's lists of docs, as GET /api/v1/docs has them, and why they could not be read
            groups: [],
            list_trouble: '',
            // The doc read last, which stays until the next one is in; null on the list
            doc: null,
            // Nothing is at the address, or it could not be read now, and why
            lost: false,
            trouble: '',
        };
    },
    computed: {
        steps: function () {
            return page_under.at;
        },
        // The doc open, as its address has it: 'tokens', 'reference/config'; '' on the list
        at: function () {
            return this.steps.join('/');
        },
        // Every doc there is, on the shelf it stands on: {name, items: [{at, name, says, icon,
        // group, href}]}, the sections first, each in its group of Home
        shelves: function () {
            const sections = CATEGORIES.filter(v => (v.key !== 'docs')).map(v => ({at: v.key, name: v.name, says: v.says, icon: v.icon, group: v.group, href: `/docs/${v.key}`}));
            const others = this.groups.map(v => ({name: v.name, items: v.docs.map(vv => ({at: vv.at, name: vv.name, says: vv.says, icon: SHEET_ICON, group: v.name, href: `/docs/${vv.at}`}))}));
            return [{name: 'Sections', items: sections}].concat(others);
        },
        name: function () {
            const found = this.shelves.flatMap(v => v.items).find(v => (v.at === this.at));
            return (found === undefined) ? '' : found.name;
        },
    },
    watch: {
        at: {
            immediate: true,
            handler: function (at, before) {
                if (before) {
                    page_under.name_drop(before.split('/'));
                }
                this.lost = false;
                this.trouble = '';
                if (at === '') {
                    this.doc = null;
                    return;
                }
                page_under.name_set(this.steps, this.name);
                this.doc_load(at);
            },
        },
    },
    methods: {
        groups_load: async function () {
            try {
                this.groups = (await doc_get('')).groups;
            }
            catch (error) {
                this.list_trouble = error.message;
            }
        },
        // Drawn once the list it stands in is known too, all at once. The answer for a doc left
        // meanwhile is dropped
        doc_load: async function (at) {
            let doc = null;
            try {
                doc = await doc_get(`/${at.split('/').map(v => encodeURIComponent(v)).join('/')}`);
                await this.listed;
            }
            catch (error) {
                if (at === this.at) {
                    this.trouble = error.message;
                }
                return;
            }
            if (at !== this.at) {
                return;
            }
            if (doc === null) {
                this.lost = true;
                return;
            }
            this.doc = doc;
        },
    },
    created: function () {
        this.listed = this.groups_load();
    },
};

// What serviceman answers at /api/v1/docs<path>; null when there is no such doc
async function doc_get(path)
{
    const answer = await fetch(`/api/v1/docs${path}`, {cache: 'no-store'}).catch(function () {
        throw new Error('serviceman is not answering');
    });
    const loaded = await answer.json();
    if (answer.status === 404) {
        return null;
    }
    if (answer.ok === false) {
        throw new Error(loaded.error || `serviceman answered ${answer.status}`);
    }
    return loaded;
}

export default docs_pane;
