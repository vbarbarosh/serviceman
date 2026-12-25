import board_cell from './board_cell.js';
import board_sign from './board_sign.js';
import clamp from './clamp.js';
import drag_follow from './drag_follow.js';
import names_put from './names_put.js';
import place_in_cells from './place_in_cells.js';

// From how many on the left column has a box to find one in: fewer are seen at a glance
const FIND_FROM = 10;
// How long the copy under the pointer takes to its cell once it is let go, as the cells take
const LAND_MS = 160;
// The place of one held over the left column: off the right one
const OFF = -1;

// Two columns to put something together from: every one there is on the left, those that are in
// it on the right, in their order. One of the left dragged to the right goes in where it is let
// go, a click puts it last; on the right a drag changes the order, and × or a drag back to the
// left takes one out. While one is dragged the right column shows what it would be, and that is
// what a drop asks for. A finger drags by the handle alone, so that the page scrolls under it
// everywhere else; an arrow key moves the one whose handle has the focus.
//
//     items     every one there is, [{name, title, hint, icon, says, tone}]: hint what its title
//               says besides, the rest as board_cell takes it
//     picked    the names of those on the right, in their order
//     words     what the columns say: {all, here} their titles, {find} the find box, {none} the
//               left one with nothing in it, {empty} the right one, {put, off} what a click does
//     said      what the last change came to, {text, tone, why}, or null: why it was refused, ''
//     typed     whether what is typed on the page outside a field goes to its find box
//
// Emits: change(names), the right column as it is to be. The slot is what stands under it.
const board_pick = {
    template: `
<div class="board-pick" :class="{dragging: (held !== null)}">
    <section ref="all" class="card board-all" :class="{over: (place === OFF)}" :aria-label="words.all">
        <div class="card-head">
            <h2>{{ words.all }} <span class="muted">{{ items.length }}</span></h2>
            <input v-if="has_find" ref="find" v-model.trim="query" type="search" class="find-box" :placeholder="words.find" :aria-label="words.find" spellcheck="false" autocomplete="off" @keydown.enter.prevent="put_first">
        </div>
        <ul v-if="(items_shown.length > 0)" class="board-cells">
            <li v-for="item of items_shown" :key="item.name" :data-name="item.name">
                <button type="button" class="board-cell" :class="{first: (item === item_first), lifted: is_lifted(item.name)}" :aria-disabled="picked.includes(item.name)" :aria-label="((picked.includes(item.name) ? words.here : words.put) + ': ' + item.title)" :title="item.hint" @pointerdown="press_put($event, item.name)" @click="click_put(item.name)">
                    <span class="board-act"><board-sign :of="(picked.includes(item.name) ? 'on' : 'put')"/></span>
                    <board-cell :item="item"/>
                </button>
            </li>
        </ul>
        <p v-else class="muted board-none">{{ ((items.length === 0) ? words.none : 'None has that in its name.') }}</p>
    </section>
    <section ref="here" class="card board-here" :class="{over: ((place !== null) && (place !== OFF))}" :aria-label="words.here">
        <div class="card-head">
            <h2>{{ words.here }} <span class="muted">{{ picked.length }}</span></h2>
            <span class="board-said" :class="((said === null) ? 'muted' : said.tone)" role="status">{{ said_text }}</span>
        </div>
        <transition-group ref="list" tag="ul" name="board-slide" class="board-cells" :class="{empty: (names_shown.length === 0)}" @before-leave="cell_pin">
            <li v-for="(name, i) of names_shown" :key="name" class="board-cell" :class="{lifted: is_lifted(name)}" :title="item_of(name).hint" :data-name="name" @pointerdown="press($event, name)">
                <button type="button" class="board-grip" :aria-label="('Move ' + item_of(name).title + ', ' + (i + 1) + ' of ' + names_shown.length + ': an arrow key')" title="Drag it to its place, or press an arrow key" @keydown="key_move($event, name, i)"><board-sign of="grip"/></button>
                <board-cell :item="item_of(name)"/>
                <button type="button" class="board-off" :aria-label="(words.off + ': ' + item_of(name).title)" :title="words.off" @click="click_off(name, i)"><board-sign of="off"/></button>
            </li>
        </transition-group>
        <p v-if="(names_shown.length === 0)" class="muted board-empty">{{ ((items.length === 0) ? 'Nothing to put here yet' : words.empty) }}</p>
        <p v-if="((said !== null) && (said.why !== ''))" class="bad board-says">{{ said.why }}</p>
        <slot/>
    </section>
    <div v-if="(ghost !== null)" ref="ghost" class="board-ghost" :style="{left: (ghost.left + 'px'), top: (ghost.top + 'px'), width: (ghost.width + 'px')}" aria-hidden="true"><span class="board-act"><board-sign of="grip"/></span><board-cell :item="item_of(ghost.name)"/></div>
</div>
`,
    components: {'board-cell': board_cell, 'board-sign': board_sign},
    props: {
        items: {type: Array, required: true},
        picked: {type: Array, required: true},
        words: {type: Object, required: true},
        said: {type: Object, default: null},
        typed: {type: Boolean, default: false},
    },
    emits: ['change'],
    data: function () {
        // held: the name of the one dragged, or null; place: where it would stand on the right,
        // OFF over the left column, null anywhere else; ghost: its copy under the pointer, {name,
        // left, top, width}, on its way to its cell too
        return {OFF, query: '', held: null, place: null, ghost: null};
    },
    computed: {
        has_find: function () {
            return this.items.length >= FIND_FROM;
        },
        items_shown: function () {
            const words = this.query.toLowerCase();
            return this.items.filter(v => `${v.title}\n${v.name}\n${v.hint}`.toLowerCase().includes(words));
        },
        // What Enter puts on the right while something is looked for: of those not there yet, the
        // first that begins with what was typed, or the first
        item_first: function () {
            const words = this.query.toLowerCase();
            const free = (words === '') ? [] : this.items_shown.filter(v => this.picked.includes(v.name) === false);
            return free.find(v => v.title.toLowerCase().startsWith(words)) || free[0] || null;
        },
        // The right column as it would be were the held one let go now
        names_shown: function () {
            if ((this.held === null) || (this.place === null)) {
                return this.picked;
            }
            return (this.place === OFF) ? this.picked.filter(v => v !== this.held) : names_put(this.picked, this.held, this.place);
        },
        said_text: function () {
            if (this.said !== null) {
                return this.said.text;
            }
            return (this.picked.length > 1) ? 'Drag to change the order' : '';
        },
    },
    created: function () {
        // Ends the drag under way
        this.drag_end = function () {};
    },
    mounted: function () {
        window.addEventListener('keydown', this.key_typed);
    },
    beforeUnmount: function () {
        this.drag_end();
        window.removeEventListener('keydown', this.key_typed);
    },
    methods: {
        // One the config names and the page does not know is said by its name
        item_of: function (name) {
            return this.items.find(v => v.name === name) || {name, title: name, hint: '', icon: '', says: '', tone: ''};
        },
        is_lifted: function (name) {
            return (this.ghost !== null) && (this.ghost.name === name);
        },
        click_put: function (name) {
            if (this.picked.includes(name) === false) {
                this.$emit('change', this.picked.concat([name]));
            }
        },
        // The × pressed is gone with its cell: the focus goes to the one now in its place
        click_off: async function (name, i) {
            this.$emit('change', this.picked.filter(v => v !== name));
            await this.$nextTick();
            const cells = this.cells_here();
            if (cells.length > 0) {
                cells[Math.min(i, cells.length - 1)].querySelector('.board-off').focus({preventScroll: true});
            }
        },
        put_first: function () {
            if (this.item_first !== null) {
                this.click_put(this.item_first.name);
            }
        },
        press_put: function (event, name) {
            if ((event.pointerType === 'mouse') && (this.picked.includes(name) === false)) {
                this.drag_begin(event, name);
            }
        },
        press: function (event, name) {
            const is_grip = (event.target.closest('.board-grip') !== null);
            if (is_grip || ((event.pointerType === 'mouse') && (event.target.closest('button') === null))) {
                this.drag_begin(event, name);
            }
        },
        // To the left and to the right by one, up and down by a row
        key_move: async function (event, name, i) {
            const cells = this.cells_here();
            const across = cells.filter(v => v.offsetTop === cells[0].offsetTop).length;
            const step = {ArrowLeft: -1, ArrowUp: -across, ArrowRight: 1, ArrowDown: across}[event.key];
            if ((step === undefined) || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }
            event.preventDefault();
            const grip = event.currentTarget;
            const place = clamp(0, this.picked.length - 1, i + step);
            if (place !== i) {
                this.$emit('change', names_put(this.picked, name, place));

                // A cell the page moves loses the focus: the next key moves the same one on
                await this.$nextTick();
                grip.focus();
            }
        },
        // What is typed goes to the find box, its first letter too
        key_typed: function (event) {
            const is_letter = (event.key.length === 1) && (event.key !== ' ') && (event.key !== '/');
            const is_command = event.ctrlKey || event.metaKey || event.altKey;
            if (this.typed && this.has_find && is_letter && (is_command === false) && (event.target.closest('input, textarea, select, [contenteditable], dialog') === null)) {
                this.$refs.find.focus();
            }
        },
        drag_begin: function (event, name) {
            this.drag_end();
            this.drag_end = drag_follow(event, {
                move: v => this.drag_move(name, v),
                drop: v => this.drag_drop(name, v),
                cancel: () => this.drag_cancel(),
            });
        },
        drag_move: function (name, at) {
            this.held = name;
            this.ghost = {name, left: at.left, top: at.top, width: at.width};
            this.place = this.place_at(at.x, at.y);
        },
        drag_drop: function (name, at) {
            this.drag_move(name, at);
            const names = this.names_shown;
            this.drag_cancel();
            if (names.join() !== this.picked.join()) {
                this.$emit('change', names);
            }
        },
        drag_cancel: function () {
            this.held = null;
            this.place = null;
            this.ghost_land(this.ghost);
        },
        // Where the held one would stand were it let go at this point of the screen
        place_at: function (x, y) {
            if (is_within(this.$refs.all, x, y)) {
                return this.picked.includes(this.held) ? OFF : null;
            }
            if (is_within(this.$refs.here, x, y) === false) {
                return null;
            }
            const box = this.$refs.list.$el.getBoundingClientRect();
            return place_in_cells(this.cells_here().map(v => ({left: v.offsetLeft, top: v.offsetTop, width: v.offsetWidth, height: v.offsetHeight})), x - box.left, y - box.top);
        },
        // The right column's cells, those on their way out aside
        cells_here: function () {
            return Array.from(this.$refs.list.$el.children).filter(v => v.classList.contains('board-slide-leave-active') === false);
        },
        // A cell on its way out stays where it stood, and the others close up under it
        cell_pin: function (cell) {
            const {offsetLeft, offsetTop, offsetWidth} = cell;
            Object.assign(cell.style, {left: `${offsetLeft}px`, top: `${offsetTop}px`, width: `${offsetWidth}px`});
        },
        // The copy let go goes to the cell it stands for, wherever that is now, and is gone. A
        // cell on its way is measured where it will be, by its offset in its list
        ghost_land: async function (ghost) {
            await this.$nextTick();
            const cell = this.cells_here().find(v => v.dataset.name === ghost.name) || Array.from(this.$refs.all.querySelectorAll('[data-name]')).find(v => v.dataset.name === ghost.name);
            if ((cell !== undefined) && (this.ghost === ghost) && (window.matchMedia('(prefers-reduced-motion: reduce)').matches === false)) {
                const list = cell.parentElement.getBoundingClientRect();
                const move = `translate(${list.left + cell.offsetLeft - ghost.left}px, ${list.top + cell.offsetTop - ghost.top}px)`;
                await this.$refs.ghost.animate([{transform: 'none'}, {transform: move}], {duration: LAND_MS, easing: 'ease-out'}).finished;
            }
            if (this.ghost === ghost) {
                this.ghost = null;
            }
        },
    },
};

function is_within(element, x, y)
{
    const box = element.getBoundingClientRect();
    return (x >= box.left) && (x <= box.right) && (y >= box.top) && (y <= box.bottom);
}

export default board_pick;
