import head_fill from './head_fill.js';
import page_under from './page_under.js';

// What is open under a page's list, drawn in its place: the slot stands in #page-under while
// page_under is at `at`, and the list waits under it as it was left, its find box, its chips,
// where it was scrolled. The head on top is its own meanwhile, as any page's (page_top). Something
// open under this one covers it the same way. With nothing to show there, its address says so in
// its place, with the way back (under_room).
//
//     at        the steps to it: ['new'], ['<id>']
//     name      what the crumbs and the head call it
//     title     what the head calls it, where its crumb's word alone does not say of what: Change
//               agency, its crumb Change; '' for its name
//     says      the line under its name: what it is, or what is wrong with it; tone 'bad' or 'warn'
//               for that
//     lost      there is nothing to show there, and nothing is wrong: it went, or it is not yet
//     trouble   why it cannot be shown now, or ''; with lost, what is said of it, where "It is
//               not in Tokens any more, or never was." says too little
//     slots     state: how it stands, beside its name in the head; acts: its buttons, after that
//
// Emits: open, each time it comes into view from the list, by a click or by its address
const under_page = {
    template: `
<head-fill v-if="holds" :at="at" :says="says" :tone="tone">
    <template #state><slot name="state"/></template>
    <template #acts><slot name="acts"/></template>
</head-fill>
<Teleport v-if="holds" defer to="#page-under">
    <article ref="room" class="list form under-page" :class="{here: is_open}" tabindex="-1"><slot/></article>
</Teleport>
`,
    components: {'head-fill': head_fill},
    // What stands in it fills in the same head: a form its line and its switch (step_frame)
    provide: function () {
        return {under_at: this.at};
    },
    props: {
        at: {type: Array, required: true},
        name: {type: String, required: true},
        title: {type: String, default: ''},
        says: {type: String, default: ''},
        tone: {type: String, default: ''},
        lost: {type: Boolean, default: false},
        trouble: {type: String, default: ''},
    },
    emits: ['open'],
    computed: {
        // Whether the address is its own, or of something under it
        is_asked: function () {
            return page_under.holds(this.at);
        },
        is_missing: function () {
            return this.is_asked && (this.lost || (this.trouble !== ''));
        },
        holds: function () {
            return this.is_asked && (this.is_missing === false);
        },
        is_open: function () {
            return page_under.is_open(this.at);
        },
        // What stands in its place, null for nothing
        missing: function () {
            return this.is_missing ? {lost: this.lost, trouble: this.trouble} : null;
        },
    },
    watch: {
        is_asked: {
            immediate: true,
            handler: function (is_asked) {
                if (is_asked) {
                    page_under.name_set(this.at, this.name, this.title);
                }
                else {
                    page_under.name_drop(this.at);
                }
            },
        },
        name: 'name_say',
        title: 'name_say',
        // At once, not with the next draw: a page opened after this one may have its own to say
        missing: {
            immediate: true,
            flush: 'sync',
            handler: function (missing, before) {
                if (missing !== null) {
                    page_under.lost = missing.lost;
                    page_under.trouble_say(this, missing.trouble);
                }
                else if (before) {
                    this.missing_clear();
                }
            },
        },
        holds: {
            immediate: true,
            handler: function (holds) {
                if (holds) {
                    this.arrive();
                }
            },
        },
    },
    methods: {
        // The keys go to what opened: Page Down scrolls it, Tab reaches its first field
        arrive: async function () {
            this.$emit('open');
            await this.$nextTick();
            const room = this.$refs.room;
            if ((room !== undefined) && (room !== null) && (room.contains(document.activeElement) === false)) {
                room.focus({preventScroll: true});
            }
        },
        // Called anew while it is open
        name_say: function () {
            if (this.is_asked) {
                page_under.name_set(this.at, this.name, this.title);
            }
        },
        missing_clear: function () {
            page_under.lost = false;
            page_under.trouble_say(this, '');
        },
    },
    beforeUnmount: function () {
        if (this.is_missing) {
            this.missing_clear();
        }
        if (this.is_asked) {
            page_under.name_drop(this.at);
        }
    },
};

export default under_page;
