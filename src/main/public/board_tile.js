import name_hue from './name_hue.js';

// An app as a board draws it: its letter in a tile of a colour its name gives it
const board_tile = {
    template: `<span class="board-tile" :style="{'--hue': hue}">{{ letter }}</span>`,
    props: {
        // {name, title}
        app: {type: Object, required: true},
    },
    computed: {
        hue: function () {
            return name_hue(this.app.name);
        },
        letter: function () {
            return Array.from(this.app.title || this.app.name)[0].toUpperCase();
        },
    },
};

export default board_tile;
