import board_tile from './board_tile.js';

// Every app there is, each to drag onto a board, beside the boards and beside one board on its
// own page; one of a board's dropped back here comes off it (boards_pane has the dragging).
//
//     apps      [{name, title}]
//     lifted    the name of the app being dragged from here, or null
//     over      whether a dragged one would land here
//     says      what to do with them, under the last one
//
// Emits: press(event, name)
const board_palette = {
    template: `
<aside class="boards-palette" :class="{over}" aria-label="Every app" data-palette="1">
    <h2>Every app <span class="muted">{{ apps.length }}</span></h2>
    <input v-model="query" type="search" class="find-box" placeholder="Find an app" spellcheck="false" aria-label="Find an app in the palette">
    <ul class="board-cells palette-cells">
        <li v-for="item of apps_shown" :key="item.name" class="board-cell" :class="{lifted: (item.name === lifted)}" :title="(item.title + ' · ' + item.name)" @pointerdown="$emit('press', $event, item.name)">
            <board-tile :app="item"/>
            <span class="board-cell-name">{{ item.title }}</span>
        </li>
    </ul>
    <p v-if="(apps_shown.length === 0)" class="muted">{{ (apps.length === 0 ? 'No app yet: one dropped on Apps lands here.' : 'No app has that in its name.') }}</p>
    <p v-else class="muted boards-palette-says">{{ says }}</p>
</aside>
`,
    components: {'board-tile': board_tile},
    props: {
        apps: {type: Array, required: true},
        lifted: {type: String, default: null},
        over: {type: Boolean, required: true},
        says: {type: String, required: true},
    },
    emits: ['press'],
    data: function () {
        return {query: ''};
    },
    computed: {
        apps_shown: function () {
            const words = this.query.trim().toLowerCase();
            return (words === '') ? this.apps : this.apps.filter(v => v.title.toLowerCase().includes(words) || v.name.toLowerCase().includes(words));
        },
    },
};

export default board_palette;
