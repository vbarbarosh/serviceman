import page_under from './page_under.js';

// What is open under a page's list, drawn in its place: the slot stands in #page-under while
// page_under is at `at`, and the list waits under it as it was left, its find box, its chips,
// where it was scrolled. Something open under this one covers it the same way. With nothing to
// show there, its address says so in its place, with the way back (under_room).
//
//     at        the steps to it: ['new'], ['<id>']
//     name      what the crumbs call it
//     lost      there is nothing to show there, and nothing is wrong: it went, or it is not yet
//     trouble   why it cannot be shown now, or ''; with lost, what is said of it, where "It is
//               not in Tokens any more, or never was." says too little
//
// Emits: open, each time it comes into view from the list, by a click or by its address
const under_page = {
    template: `
<Teleport v-if="holds" defer to="#page-under">
    <article ref="room" class="list form under-page" :class="{here: is_open}" tabindex="-1"><slot/></article>
</Teleport>
`,
    props: {
        at: {type: Array, required: true},
        name: {type: String, required: true},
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
                    page_under.name_set(this.at, this.name);
                }
                else {
                    page_under.name_drop(this.at);
                }
            },
        },
        name: function (name) {
            if (this.is_asked) {
                page_under.name_set(this.at, name);
            }
        },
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
