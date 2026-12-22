// How far its button may scroll before it closes, in px
const SCROLL_KEPT = 60;

// A ⋯ and the menu it opens beside it: what a row can do, one line each. The menu is drawn over
// the page, not in the row, so no card or scrolling table cuts it, and it opens upwards where
// there is no room under the button. A pick closes it, and Esc and a press outside it; the arrows,
// Home and End move in it, and Esc gives the keys back to the button. A page that still scrolls as
// it opens takes it along; one scrolled away from it closes it. A question an action asks (Remove
// it?) stands in it, in place of its lines. No click in it reaches the row.
//
//     label      what the button says to a screen reader and in its title
//     asking     whether a question stands in it: a press on its lines then does not close it
//
// Slot: the lines, buttons and links; {close}
// Emits: closed, as it goes away
const menu_pop = {
    template: `
<span class="menu-pop" @click.stop @mousedown.stop>
    <button ref="button" type="button" class="dt-menu" :title="label" :aria-label="label" aria-haspopup="menu" :aria-expanded="String(open)" @click="click_button" @keydown.down.prevent="open_at_first"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
    <span v-if="open" ref="menu" popover="manual" class="item-menu menu-pop-list" :class="{asking}" role="menu" @click="click_menu" @keydown="key_menu"><slot :close="close"/></span>
</span>
`,
    props: {
        label: {type: String, default: 'What it can do'},
        asking: {type: Boolean, default: false},
    },
    emits: ['closed'],
    data: function () {
        return {open: false};
    },
    watch: {
        // A question is wider or taller than the lines it takes the place of
        asking: function () {
            this.$nextTick(this.refresh_place);
        },
    },
    methods: {
        click_button: function () {
            if (this.open) {
                this.close();
                return;
            }
            this.open_menu();
        },
        open_at_first: async function () {
            await this.open_menu();
            this.focus_line(0);
        },
        open_menu: async function () {
            if (this.open) {
                return;
            }
            this.open = true;
            await this.$nextTick();
            this.$refs.menu.showPopover();
            this.refresh_place();
            this.opened_top = this.$refs.button.getBoundingClientRect().top;
            document.addEventListener('pointerdown', this.press_outside, true);
            document.addEventListener('keydown', this.key_escape, true);
            window.addEventListener('scroll', this.scroll_outside, true);
            window.addEventListener('resize', this.close);
        },
        close: function () {
            if (this.open === false) {
                return;
            }
            this.open = false;
            this.let_go();
            this.$emit('closed');
        },
        let_go: function () {
            document.removeEventListener('pointerdown', this.press_outside, true);
            document.removeEventListener('keydown', this.key_escape, true);
            window.removeEventListener('scroll', this.scroll_outside, true);
            window.removeEventListener('resize', this.close);
        },
        // Under the button, its right edge on the button's; over it when there is no room under,
        // and never past the window's edges
        refresh_place: function () {
            const menu = this.$refs.menu;
            if ((menu === undefined) || (menu === null)) {
                return;
            }
            const at = this.$refs.button.getBoundingClientRect();
            const size = menu.getBoundingClientRect();
            const under = at.bottom + 4;
            const fits = (under + size.height <= window.innerHeight - 8) || (at.top - 4 - size.height < 8);
            menu.style.top = `${Math.max(8, fits ? Math.min(under, window.innerHeight - 8 - size.height) : (at.top - 4 - size.height))}px`;
            menu.style.left = `${Math.max(8, Math.min(at.right - size.width, window.innerWidth - 8 - size.width))}px`;
        },
        // A line picked closes the menu, unless it asked something in its place
        click_menu: async function (event) {
            if (event.target.closest('button, a') === null) {
                return;
            }
            await this.$nextTick();
            if (this.asking === false) {
                this.close();
            }
        },
        press_outside: function (event) {
            if (this.$el.contains(event.target) === false) {
                this.close();
            }
        },
        scroll_outside: function (event) {
            if (this.$refs.menu.contains(event.target)) {
                return;
            }
            if (Math.abs(this.$refs.button.getBoundingClientRect().top - this.opened_top) > SCROLL_KEPT) {
                this.close();
                return;
            }
            this.refresh_place();
        },
        key_escape: function (event) {
            if (event.key === 'Escape') {
                event.stopPropagation();
                this.close();
                this.$refs.button.focus();
            }
        },
        key_menu: function (event) {
            const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
            const lines = this.lines();
            if (step !== undefined) {
                event.preventDefault();
                const at = lines.indexOf(document.activeElement) + step;
                this.focus_line((at < 0) ? lines.length - 1 : ((at === lines.length) ? 0 : at));
            }
            else if ((event.key === 'Home') || (event.key === 'End')) {
                event.preventDefault();
                this.focus_line((event.key === 'Home') ? 0 : lines.length - 1);
            }
        },
        lines: function () {
            return [...this.$refs.menu.querySelectorAll('button:not(:disabled), a')];
        },
        focus_line: function (index) {
            const line = this.lines()[index];
            if (line !== undefined) {
                line.focus();
            }
        },
    },
    beforeUnmount: function () {
        this.let_go();
    },
};

export default menu_pop;
