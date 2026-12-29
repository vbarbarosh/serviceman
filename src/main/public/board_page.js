import board_host from './board_host.js';
import board_pick from './board_pick.js';

const RE_NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const WORDS_APPS = {
    all: 'Every app',
    here: 'On the board',
    find: 'Find an app',
    none: 'No app yet: one dropped on Services shows here.',
    empty: 'Drag an app here, or press its +',
    put: 'Put it on the board',
    off: 'Take it off the board',
};
const WORDS_MACHINES = {
    all: 'Every machine',
    here: 'Published on',
    find: 'Find a machine',
    none: 'No machine yet: one joins on Remotes.',
    empty: 'On no machine yet: drag one here, or press its +',
    put: 'Publish on it',
    off: 'Take the board off it',
};

// The rest of a board's page: its apps beside every app, the machines it is published on beside
// every machine, each put together by dragging (board_pick), and its name. Each change is asked
// of the page that holds the boards (boards_pane), which saves it.
//
//     board      {name, apps, machines, port}
//     boards     every board, for the names taken
//     apps       every app there is, as board_pick takes them
//     machines   every machine, the same
//     said       what the last change of this board came to, {part, text, tone, why}, part the
//                one it was of: apps, machines, name; or null
//     busy       whether a change is being saved
//
// Emits: change(part, names), part apps or machines; rename(name)
const board_page = {
    template: `
<div class="boards-pane board-parts">
    <board-pick :items="apps" :picked="board.apps" :words="WORDS_APPS" :said="said_of('apps')" :inert="is_renaming" typed @change="$emit('change', 'apps', $event)"/>
    <board-pick :items="machines" :picked="board.machines" :words="WORDS_MACHINES" :said="said_of('machines')" :inert="is_renaming" @change="$emit('change', 'machines', $event)">
        <p v-if="(board.machines.length > 0)" class="muted board-says"><a :href="url" target="_blank" rel="noopener">{{ url }}</a> opens it there, and nowhere else. The microphone, the camera and screen recording work at that address with no certificate.</p>
    </board-pick>
    <form class="card board-rename" @submit.prevent="submit_rename">
        <label for="board-name">Name</label>
        <input id="board-name" v-model.trim="name" class="sf-mono" :class="{wrong: (name_problem !== '')}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="board-name-says">
        <span class="muted">.localhost:{{ board.port }}</span>
        <button type="submit" :disabled="(busy || (name === board.name) || (name_problem !== ''))">Rename</button>
        <span id="board-name-says" :class="name_said.tone" role="status">{{ name_said.text }}</span>
    </form>
</div>
`,
    components: {'board-pick': board_pick},
    props: {
        board: {type: Object, required: true},
        boards: {type: Array, required: true},
        apps: {type: Array, required: true},
        machines: {type: Array, required: true},
        said: {type: Object, default: null},
        busy: {type: Boolean, required: true},
    },
    emits: ['change', 'rename'],
    data: function () {
        return {WORDS_APPS, WORDS_MACHINES, name: this.board.name};
    },
    computed: {
        url: function () {
            return `http://${board_host(this.board, this.board.name)}/`;
        },
        // The page goes on at another address once it has its new name: nothing on it is changed
        // until then
        is_renaming: function () {
            return this.busy && (this.said_of('name') !== null);
        },
        // What is wrong with the name as typed, or ''
        name_problem: function () {
            if (RE_NAME.test(this.name) === false) {
                return 'Lowercase letters, digits and hyphens only';
            }
            return this.boards.some(v => (v.name === this.name) && (v.name !== this.board.name)) ? 'Another board has it' : '';
        },
        name_said: function () {
            if (this.name_problem !== '') {
                return {text: this.name_problem, tone: 'bad'};
            }
            const said = this.said_of('name');
            return (said === null) ? {text: '', tone: ''} : {text: `${said.text}${(said.why === '') ? '' : `: ${said.why}`}`, tone: said.tone};
        },
    },
    methods: {
        said_of: function (part) {
            return ((this.said !== null) && (this.said.part === part)) ? this.said : null;
        },
        submit_rename: function () {
            if ((this.name !== this.board.name) && (this.name_problem === '')) {
                this.$emit('rename', this.name);
            }
        },
    },
};

export default board_page;
