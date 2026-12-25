import board_tile from './board_tile.js';

// An app or a machine where a board is put together: its letter in a tile, or its icon, its name
// whole, and what is wrong with it while something is
//
//     item    {name, title, icon, says, tone}: icon the inside of a 24x24 stroked svg, '' for an
//             app; says '' while nothing is wrong with it, tone its colour, bad or warn
//
// A long name breaks after a slash, a dot, a hyphen or an underscore, and is cut on its second
// line, or its first with something wrong to say under it, which never is.
const board_cell = {
    template: `
<span class="board-cell-what">
    <board-tile v-if="(item.icon === '')" :app="item"/>
    <span v-else class="board-tile machine" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="item.icon"/></span>
    <span class="board-cell-text">
        <span class="board-cell-name">{{ title }}</span>
        <span v-if="(item.says !== '')" class="board-cell-says" :class="item.tone">{{ item.says }}</span>
    </span>
</span>
`,
    components: {'board-tile': board_tile},
    props: {
        item: {type: Object, required: true},
    },
    computed: {
        title: function () {
            return this.item.title.replace(/[/._-]/g, '$&\u200b');
        },
    },
};

export default board_cell;
