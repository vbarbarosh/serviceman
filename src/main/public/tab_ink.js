// The underline of the open tab, as one element for the whole row: when the pick changes it
// slides from where it was to where it belongs, instead of appearing there. A row that scrolls
// sideways, as a phone's does, is moved with it, so that the open tab stands in what shows
const tab_ink = {
    template: `<span class="tabink" :class="{still}" :style="{transform: 'translate(' + left + 'px, ' + top + 'px)', width: width + 'px'}"/>`,
    // The pick goes in the mark, and a changed mark slides the line to the tab picked. Whatever
    // else moves or resizes a tab of the row (a count that arrives after the page opened, a
    // label, a skin's faces, a tab shown or gone) is measured again as it happens: the line
    // stays under its tab, with no slide (ResizeObserver, MutationObserver)
    props: ['mark'],
    data: function () {
        return {left: 0, top: 0, width: 0, still: true};
    },
    watch: {
        mark: function () {
            this.$nextTick(() => this.move());
        },
    },
    methods: {
        allow_slides: function () {
            this.still = false;
        },
        // The row changed under the line: it goes straight to the tab's new place, and a row that
        // scrolls goes by as much, so the open tab stays where it was seen. A row of another
        // width, a phone turned on its side, brings it in anew.
        follow: function () {
            const was = this.still;
            const left = this.left;
            const bar = this.$el.parentElement.parentElement;
            this.still = true;
            if (bar.clientWidth === this.bar_width) {
                this.place();
                bar.scrollBy({left: this.left - left, behavior: 'instant'});
            }
            else {
                this.move();
            }
            if (was === false) {
                requestAnimationFrame(() => requestAnimationFrame(this.allow_slides));
            }
        },
        // Another tab is open: the line goes under it, and a row that scrolls brings it to its
        // middle. The row alone is moved, never the page, as scrollIntoView would move it.
        move: function () {
            const bar = this.$el.parentElement.parentElement;
            this.place();
            this.bar_width = bar.clientWidth;
            bar.scrollTo({left: this.left - (bar.clientWidth - this.width)/2, behavior: this.still ? 'instant' : 'auto'});
        },
        // Every tab of the row and the row itself, the line's own element left out
        watch_row: function () {
            this.sizes.disconnect();
            const row = this.$el.parentElement;
            this.sizes.observe(row);
            for (const item of row.children) {
                if (item !== this.$el) {
                    this.sizes.observe(item);
                }
            }
        },
        place: function () {
            const row = this.$el.parentElement;
            // A tab under More ▾ is in the row twice, itself and the button that says its name:
            // one of the two shows
            const on = [...row.querySelectorAll('.tab.on')].find(v => (v.offsetParent !== null));
            if (on === undefined) {
                this.width = 0;
                return;
            }
            // Under the tab itself, on whichever row it is: a narrow page wraps the tabs. Measured
            // from the row: More ▾ sits in a wrapper of its own, which its offsets start from
            let left = 0;
            let top = 0;
            for (let at = on; (at !== null) && (at !== row); at = at.offsetParent) {
                left += at.offsetLeft;
                top += at.offsetTop;
            }
            this.left = left;
            this.top = top + on.offsetHeight - 1;
            this.width = on.offsetWidth;
        },
    },
    mounted: function () {
        // A page opened anew draws the line under its tab at once; only a move after that
        // slides, rather than the line flying in from the corner
        this.move();
        requestAnimationFrame(() => requestAnimationFrame(this.allow_slides));
        // A narrower window wraps the row; web fonts landing after the first paint, a count, a
        // skin picked make a tab wider; a tab shown or gone moves the ones after it
        this.sizes = new ResizeObserver(() => this.follow());
        this.tabs = new MutationObserver(() => this.watch_row());
        this.tabs.observe(this.$el.parentElement, {childList: true});
        this.watch_row();
    },
    unmounted: function () {
        this.sizes.disconnect();
        this.tabs.disconnect();
    },
};

export default tab_ink;
