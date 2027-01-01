import CATEGORIES from './categories.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import scroller_of from './scroller_of.js';

// How long after the last move of the page the place read is kept
const PLACE_AFTER_MS = 150;

// One doc of Documentation, to read: on the left every doc there is, in the list Home has, the
// open one marked; the doc under a head of its own, a section's with the way to the section
// itself; on the right its parts. Where the window is narrow the list goes, the crumb leads to
// it, and the parts are a row over the text.
//
// A part is an address too, #how-it-works, which the browser scrolls to. Where the doc is
// scrolled is kept with its address, so that Back to it, and a reload, find the place again.
const doc_page = {
    template: `
<div ref="room" class="doc" :class="{old: (is_drawn === false)}" @click.capture="place_keep">
    <nav ref="list" class="card doc-list" aria-label="Every topic">
        <div v-for="group of groups" :key="group.name" class="home-group" role="group" :aria-label="group.name">
            <span v-if="group.is_said" class="doc-list-name" aria-hidden="true">{{ group.name }}</span>
            <a v-for="v of group.items" :key="v.at" class="home-page" :class="{on: (v.at === at)}" :href="v.href" :title="v.says" :aria-current="((v.at === at) ? 'page' : null)">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="v.icon"/>
                <span class="home-page-name">{{ v.name }}</span>
            </a>
        </div>
    </nav>
    <page-head category="docs" :title="doc.name" :icon="item.icon">
        <template v-if="(item.says !== '')" #says>{{ item.says }}</template>
        <template v-if="(section !== null)" #acts><button type="button" @click="$emit('pick', section.key)">Open {{ section.name }}</button></template>
    </page-head>
    <nav v-if="(doc.parts.length > 0)" class="doc-parts" aria-label="On this page">
        <b>On this page</b>
        <a v-for="part of doc.parts" :key="part.id" :href="('#' + part.id)">{{ part.name }}</a>
    </nav>
    <section class="card doc-card"><div ref="text" class="doc-text" v-html="doc.html"/></section>
</div>
`,
    components: {'page-head': page_head},
    emits: ['pick'],
    props: {
        // The doc as serviceman drew it, {at, name, html, parts}: the one before while the one
        // its address names is on its way
        doc: {type: Object, required: true},
        // Every doc there is, on its shelf (docs_pane)
        shelves: {type: Array, required: true},
    },
    computed: {
        at: function () {
            return page_under.at.join('/');
        },
        is_drawn: function () {
            return (this.doc.at === this.at);
        },
        item: function () {
            return this.shelves.flatMap(v => v.items).find(v => (v.at === this.doc.at)) || {icon: '', says: ''};
        },
        // The section the doc is the topic of, null for a longer doc
        section: function () {
            return CATEGORIES.find(v => (v.key === this.doc.at)) || null;
        },
        // The sections in Home's groups, parted by a line as there, then each other shelf, named
        groups: function () {
            const [sections, ...others] = this.shelves;
            const names = Array.from(new Set(sections.items.map(v => v.group)));
            const parted = names.map(v => ({name: v, is_said: false, items: sections.items.filter(vv => (vv.group === v))}));
            return parted.concat(others.map(v => ({name: v.name, is_said: true, items: v.items})));
        },
    },
    watch: {
        at: {
            flush: 'post',
            handler: function () {
                this.item_show();
            },
        },
        doc: {
            flush: 'post',
            handler: function () {
                this.place_go();
                // The link pressed went with the doc it stood in: the keys scroll this one
                if (document.activeElement === document.body) {
                    this.box.focus({preventScroll: true});
                }
            },
        },
    },
    methods: {
        // The open doc's row, in a list that scrolls by itself where the window is low
        item_show: function () {
            const row = this.$refs.list.querySelector('.on');
            if (row !== null) {
                row.scrollIntoView({block: 'nearest'});
            }
        },
        scrolled: function () {
            clearTimeout(this.keeping);
            this.keeping = setTimeout(this.place_keep, PLACE_AFTER_MS);
        },
        place_keep: function () {
            clearTimeout(this.keeping);
            if (this.is_drawn) {
                window.history.replaceState(Object.assign({}, window.history.state, {doc_top: this.box.scrollTop}), '');
            }
        },
        // To where the doc was left, to the part its address names, or to its top
        place_go: function () {
            clearTimeout(this.keeping);
            if (this.is_drawn === false) {
                return;
            }
            const kept = window.history.state;
            if ((kept !== null) && (kept.doc_top !== undefined)) {
                this.box.scrollTop = kept.doc_top;
                return;
            }
            const anchor = Array.from(this.$refs.text.querySelectorAll('.anchor')).find(v => (v.hash === window.location.hash));
            if (anchor === undefined) {
                this.box.scrollTop = 0;
                return;
            }
            anchor.parentElement.scrollIntoView();
        },
    },
    mounted: function () {
        this.box = scroller_of(this.$refs.room);
        this.box.addEventListener('scroll', this.scrolled, {passive: true});
        window.addEventListener('popstate', this.place_go);
        this.item_show();
        this.place_go();
    },
    beforeUnmount: function () {
        clearTimeout(this.keeping);
        this.box.removeEventListener('scroll', this.scrolled);
        window.removeEventListener('popstate', this.place_go);
    },
};

export default doc_page;
