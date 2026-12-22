import page_under from './page_under.js';

// What is open under a page's list, drawn in its place: the slot stands in #page-under while
// page_under is at `at`, and the list waits under it as it was left, its find box, its chips,
// where it was scrolled. Something open under this one covers it the same way.
//
//     at      the steps to it: ['new'], ['<id>']
//     name    what the crumbs call it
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
    },
    emits: ['open'],
    computed: {
        holds: function () {
            return page_under.holds(this.at);
        },
        is_open: function () {
            return page_under.is_open(this.at);
        },
    },
    watch: {
        holds: {
            immediate: true,
            handler: function (holds) {
                if (holds) {
                    this.arrive();
                }
                else {
                    page_under.name_drop(this.at);
                }
            },
        },
        name: function (name) {
            if (this.holds) {
                page_under.name_set(this.at, name);
            }
        },
    },
    methods: {
        // The keys go to what opened: Page Down scrolls it, Tab reaches its first field
        arrive: async function () {
            page_under.name_set(this.at, this.name);
            this.$emit('open');
            await this.$nextTick();
            const room = this.$refs.room;
            if ((room !== undefined) && (room !== null) && (room.contains(document.activeElement) === false)) {
                room.focus({preventScroll: true});
            }
        },
    },
    beforeUnmount: function () {
        if (this.holds) {
            page_under.name_drop(this.at);
        }
    },
};

export default under_page;
