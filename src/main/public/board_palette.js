import board_cell from './board_cell.js';
import board_sign from './board_sign.js';

// Every app there is, each to drag onto a board's row in the table beside it (boards_pane has the
// dragging): a mouse by all of it, a finger by its handle.
//
//     apps      every app, as board_cell takes them, each with its hint
//     lifted    the name of the one being dragged, or null
//
// Emits: press(event, name)
const board_palette = {
    template: `
<aside class="card boards-palette" aria-label="Every app">
    <div class="card-head"><h2>Every app <span class="muted">{{ apps.length }}</span></h2></div>
    <input v-model.trim="query" type="search" class="find-box" placeholder="Find an app" spellcheck="false" aria-label="Find an app in the palette">
    <ul v-if="(apps_shown.length > 0)" class="board-cells">
        <li v-for="item of apps_shown" :key="item.name" class="board-cell" :class="{lifted: (item.name === lifted)}" :title="item.hint" @pointerdown="press($event, item.name)">
            <span class="board-grip"><board-sign of="grip"/></span>
            <board-cell :item="item"/>
        </li>
    </ul>
    <p class="muted boards-palette-says">{{ says }}</p>
</aside>
`,
    components: {'board-cell': board_cell, 'board-sign': board_sign},
    props: {
        apps: {type: Array, required: true},
        lifted: {type: String, default: null},
    },
    emits: ['press'],
    data: function () {
        return {query: ''};
    },
    computed: {
        apps_shown: function () {
            const words = this.query.toLowerCase();
            return (words === '') ? this.apps : this.apps.filter(v => v.title.toLowerCase().includes(words) || v.name.toLowerCase().includes(words));
        },
        // What to do with them, or why there are none
        says: function () {
            if (this.apps_shown.length > 0) {
                return 'Drag an app onto a board\'s row; the board\'s page arranges them.';
            }
            return (this.apps.length === 0) ? 'No app yet: one dropped on Services lands here.' : 'No app has that in its name.';
        },
    },
    methods: {
        press: function (event, name) {
            if ((event.pointerType === 'mouse') || (event.target.closest('.board-grip') !== null)) {
                this.$emit('press', event, name);
            }
        },
    },
};

export default board_palette;
