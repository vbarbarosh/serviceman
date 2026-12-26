// The screen of a terminal as a recording has it after the first `count` events of `part`
// (cast_part), drawn by xterm at the terminal's own size, and made smaller to fit the room there
// is, never wider than it. It is looked at only: no key and no click goes to it.
//
//     part     the part being played, null while it is read
//     count    how many of its events are drawn
const recording_screen = {
    template: `
<div class="tr-room">
    <div ref="room" :style="{height: (Math.ceil(size.height*scale) + 'px')}">
        <div ref="screen" class="tr-screen" :style="{transform: ('scale(' + scale + ')')}" role="img" aria-label="The terminal as it was then"/>
    </div>
</div>
`,
    props: {
        part: {type: Object, default: null},
        count: {type: Number, required: true},
    },
    data: function () {
        // The size of the terminal as it is drawn, and the width there is for it, in px
        return {size: {width: 0, height: 0}, width: 0};
    },
    computed: {
        scale: function () {
            return ((this.size.width === 0) || (this.width === 0)) ? 1 : Math.min(1, this.width/this.size.width);
        },
        wanted: function () {
            return [this.part, this.count];
        },
    },
    watch: {
        wanted: function () {
            this.draw();
        },
    },
    methods: {
        open: async function () {
            // Fetched with the first recording looked at, not with every page
            const {Terminal} = await import('xterm');
            if (this.is_gone) {
                return;
            }
            this.term = new Terminal({
                cols: 80,
                rows: 24,
                disableStdin: true,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: 13,

                // What a program wrote in white for a dark terminal is read on a light page too
                minimumContrastRatio: 3,
                scrollback: 1000,
                theme: this.theme_read(),
            });
            this.term.open(this.$refs.screen);
            this.term.textarea.tabIndex = -1;
            this.room_watch();
            await this.draw();
        },
        // The room gets wider or narrower with the window; the colours change with the theme, and
        // with a skin, a stylesheet in the head, once it is read
        room_watch: function () {
            const _this = this;
            this.observer = new ResizeObserver(function () {
                _this.width = _this.$refs.room.clientWidth;
            });
            this.observer.observe(this.$refs.room);
            this.theme_observer = new MutationObserver(this.theme_draw);
            this.theme_observer.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
            this.theme_observer.observe(document.head, {childList: true});
            document.head.addEventListener('load', this.theme_draw, true);
        },
        theme_draw: function () {
            this.term.options.theme = this.theme_read();
        },
        // The page's own colours, as .tr-room has them (serviceman.css)
        theme_read: function () {
            const style = getComputedStyle(this.$el);
            return {background: style.backgroundColor, foreground: style.color, cursor: style.caretColor};
        },
        // To what is wanted now, one drawing at a time: while the line is dragged, what was
        // wanted meanwhile is passed over
        draw: async function () {
            if (this.is_drawing || (this.term === null)) {
                return;
            }
            this.is_drawing = true;
            while ((this.is_gone === false) && (this.part !== null) && ((this.drawn.part !== this.part) || (this.drawn.count !== this.count))) {
                await this.draw_on(this.part, this.count);
            }
            this.is_drawing = false;
        },
        // On from what is drawn; back, or another part, from its beginning
        draw_on: async function (part, count) {
            let from = this.drawn.count;
            let text = '';

            if ((this.drawn.part !== part) || (count < from)) {
                this.term.reset();
                this.term.resize(part.cols, part.rows);
                from = 0;
            }
            for (const event of part.events.slice(from, count)) {
                if (event.code === 'o') {
                    text += event.text;
                    continue;
                }
                const [cols, rows] = event.text.split('x').map(Number);
                await this.write(text);
                text = '';
                this.term.resize(cols, rows);
            }
            await this.write(text);
            this.drawn = {part, count};
            this.measure();
        },
        write: function (text) {
            return (text === '') ? null : new Promise(v => this.term.write(text, v));
        },
        measure: function () {
            const screen = this.$refs.screen && this.$refs.screen.querySelector('.xterm-screen');
            if (screen) {
                this.size = {width: screen.offsetWidth, height: screen.offsetHeight};
            }
        },
    },
    created: function () {
        // xterm, and what it has drawn, are nothing for Vue to watch
        this.term = null;
        this.drawn = {part: null, count: 0};
        this.is_drawing = false;
        this.is_gone = false;
        this.observer = null;
        this.theme_observer = null;
    },
    mounted: function () {
        this.width = this.$refs.room.clientWidth;
        this.open();
    },
    beforeUnmount: function () {
        this.is_gone = true;
        if (this.term !== null) {
            this.observer.disconnect();
            this.theme_observer.disconnect();
            document.head.removeEventListener('load', this.theme_draw, true);
            this.term.dispose();
        }
    },
};

export default recording_screen;
