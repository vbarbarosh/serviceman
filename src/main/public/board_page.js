import board_palette from './board_palette.js';
import board_tile from './board_tile.js';

const RE_NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

// The rest of a board's page: its apps, arranged by dragging with every app beside them, the
// machines it is published on, its name. Each change is asked of the page that holds the boards
// (boards_pane), which saves it.
//
//     board      {name, apps, machines, port}
//     boards     every board, for the names taken
//     apps       every app there is, [{name, title}]
//     machines   [{name, phase}], phase a dot's class
//     dragged    the app being dragged, {board, name}, board null from the palette; or null
//     over       where it would land, {board, index}, board null for the palette; or null
//     busy       whether a change is being saved
//
// Emits: press(event, board, name); app_off(name); machine_toggle(name); rename(name)
const board_page = {
    template: `
<div class="boards-pane">
    <div class="boards-layout">
        <board-palette :apps="apps" :lifted="(((dragged !== null) && (dragged.board === null)) ? dragged.name : null)" :over="((over !== null) && (over.board === null))" says="Drag an app onto the board; one of the board's dropped here comes off it." @press="(event, name) => $emit('press', event, null, name)"/>
        <div class="board-parts">
            <section class="card">
                <div class="card-head"><h2>Its apps <span class="muted">{{ board.apps.length }}</span></h2></div>
                <div class="card-body">
                    <ul class="board-cells board-drop" :class="{over: is_over(board.apps.length), empty: (board.apps.length === 0)}" :aria-label="('The apps on ' + board.name)" :data-board="board.name" :data-index="board.apps.length">
                        <li v-for="(name, index) of board.apps" :key="name" class="board-cell" :class="{over: is_over(index), lifted: ((dragged !== null) && (dragged.board === board.name) && (dragged.name === name))}" :title="(app_of(name).title + ' · ' + name.replace(/_/g, '-') + '.localhost')" :data-board="board.name" :data-index="index" @pointerdown="$emit('press', $event, board, name)">
                            <board-tile :app="app_of(name)"/>
                            <span class="board-cell-name">{{ app_of(name).title }}</span>
                            <button type="button" class="board-cell-off" :title="('Take ' + app_of(name).title + ' off ' + board.name)" :aria-label="('Take ' + app_of(name).title + ' off ' + board.name)" @click="$emit('app_off', name)">×</button>
                        </li>
                        <li v-if="(board.apps.length === 0)" class="board-drop-hint">Drag an app here from Every app</li>
                    </ul>
                    <p class="muted board-says">Drag one to move it; × takes it off.</p>
                </div>
            </section>
            <section class="card">
                <div class="card-head"><h2>Published on <span class="muted">{{ board.machines.length }}</span></h2></div>
                <div class="card-body">
                    <span class="board-machines">
                        <button v-for="machine of machines" :key="machine.name" type="button" class="board-machine" :class="{on: board.machines.includes(machine.name)}" :aria-pressed="board.machines.includes(machine.name)" :title="machine_title(machine)" :disabled="busy" @click="$emit('machine_toggle', machine.name)"><span class="dot" :class="machine.phase"></span>{{ machine.name }}</button>
                        <span v-if="(machines.length === 0)" class="muted">no machine yet: one joins on Remotes</span>
                    </span>
                    <p class="muted board-says">{{ (board.machines.length === 0) ? 'On no machine yet: click one.' : ('On ' + board.machines.join(', ') + ', open http://' + board.name + '.localhost:' + board.port + '/ there; nowhere else answers it.') }}</p>
                </div>
            </section>
            <section class="card">
                <div class="card-head"><h2>Name</h2></div>
                <div class="card-body">
                    <form class="board-rename" @submit.prevent="submit_rename">
                        <input v-model.trim="name" class="sf-mono" :class="{wrong: (name_problem !== '')}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-label="The board's name under .localhost" aria-describedby="board-name-says">
                        <span class="muted">.localhost:{{ board.port }}</span>
                        <button type="submit" :disabled="(busy || (name === board.name) || (name_problem !== ''))">Rename</button>
                    </form>
                    <p v-if="(name_problem !== '')" id="board-name-says" class="sf-hint bad board-says">{{ name_problem }}</p>
                </div>
            </section>
        </div>
    </div>
</div>
`,
    components: {'board-palette': board_palette, 'board-tile': board_tile},
    props: {
        board: {type: Object, required: true},
        boards: {type: Array, required: true},
        apps: {type: Array, required: true},
        machines: {type: Array, required: true},
        dragged: {type: Object, default: null},
        over: {type: Object, default: null},
        busy: {type: Boolean, required: true},
    },
    emits: ['app_off', 'machine_toggle', 'press', 'rename'],
    data: function () {
        return {name: this.board.name};
    },
    computed: {
        // What is wrong with the name as typed, or ''
        name_problem: function () {
            if (RE_NAME.test(this.name) === false) {
                return 'Lowercase letters, digits and hyphens only';
            }
            return this.boards.some(v => (v.name === this.name) && (v.name !== this.board.name)) ? 'Another board has it' : '';
        },
    },
    methods: {
        app_of: function (name) {
            return this.apps.find(v => v.name === name) || {name, title: name};
        },
        // Whether a dragged app would go in front of this place on the board
        is_over: function (index) {
            return (this.over !== null) && (this.over.board === this.board.name) && (this.over.index === index);
        },
        machine_title: function (machine) {
            const is_on = this.board.machines.includes(machine.name);
            return is_on ? `Published on ${machine.name}: click to take it off` : `Publish ${this.board.name} on ${machine.name}: its agent answers it on 127.0.0.1:${this.board.port}`;
        },
        submit_rename: function () {
            if ((this.name !== this.board.name) && (this.name_problem === '')) {
                this.$emit('rename', this.name);
            }
        },
    },
};

export default board_page;
