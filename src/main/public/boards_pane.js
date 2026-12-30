import CATEGORIES from './categories.js';
import board_cell from './board_cell.js';
import board_host from './board_host.js';
import board_page from './board_page.js';
import board_palette from './board_palette.js';
import board_sign from './board_sign.js';
import clock_of from './clock_of.js';
import data_table from './data_table.js';
import drag_follow from './drag_follow.js';
import machine_icon_of from './machine_icon_of.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import remote_dot from './remote_dot.js';
import remote_state_text from './remote_state_text.js';
import state_pill from './state_pill.js';

const PORT_DEFAULT = 3000;
// How many app names a board's row gives before "and N more"
const NAMED_MAX = 3;
// What a machine's cell says beside its name, by its dot (remote_dot): nothing while it answers
const SAYS_BY_DOT = {
    failed: {says: 'offline', tone: 'bad'},
    starting: {says: 'not answering', tone: 'warn'},
    running: {says: '', tone: ''},
};

// The app boards: a page of apps put together by dragging, published on machines. Every app is
// a cell in the palette; dragged onto a board's row it is on that board. A board's own page has
// its apps and its machines, each beside every one there is, and its name (board_page). A machine
// put there publishes it: that machine's agent answers it on 127.0.0.1 alone, the board at its
// name under .localhost and each app on it at its own. Each change is saved at once, the whole
// list written back (PUT /api/v1/boards); the page shows it before the answer, and takes it back
// with the reason when serviceman refuses it.
export default {
    template: `
<section class="boards-pane">
    <page-head category="boards" :count="boards.length">
        <template #acts>
            <p class="boards-note" :class="{bad: bad}" role="status">{{ note }}</p>
            <button type="button" class="primary" :disabled="busy" @click="board_add"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New board</button>
        </template>
    </page-head>
    <div class="boards-layout">
        <board-palette :apps="apps" :lifted="((ghost === null) ? null : ghost.name)" @press="press"/>
        <data-table class="boards-table" :columns="columns" :rows="rows" :rows_all="rows_all" row_key="name" :row_class="row_class_of" :under="[]" opens_text="Edit" :page_facts="false" :says_of="(row => ({text: row.line, tone: row.tone}))" :note="(bad ? note : '')" :note_bad="bad" framed :total="boards.length" :foot="foot" :empty_icon="BOARDS_ICON" empty_title="No boards yet" empty="A board is a page of apps you put together: make one, drag apps onto its row from Every app, and pick the machine it is published on.">
            <template #tools>
                <input v-model.trim="filter" type="search" placeholder="Find a board" aria-label="Find a board by its name or an app on it" spellcheck="false">
                <span class="dt-chips">
                    <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                        <span v-if="(chip.dot !== '')" class="dot" :class="chip.dot"/>
                        {{ chip.label }}
                        <span class="muted">{{ chip.count }}</span>
                    </button>
                </span>
            </template>
            <template #empty_act><button type="button" class="primary" :disabled="busy" @click="board_add"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New board</button></template>
            <template #cell="{row, column}">
                <span v-if="(column.key === 'name')" class="board-row-mark" :data-board="row.name"><name-cell :icon="BOARDS_ICON" :name="row.name" :line="row.line" :tone="row.tone"/></span>
                <template v-else-if="(column.key === 'apps')">{{ row.apps_said }}</template>
                <span v-else-if="(column.key === 'machines')" :class="{'muted dt-none': (row.board.machines.length === 0)}">{{ (row.board.machines.length === 0) ? '—' : row.board.machines.join(', ') }}</span>
                <span v-else-if="((column.key === 'address') && (row.url === null))" class="muted dt-none">—</span>
                <a v-else-if="(column.key === 'address')" class="dt-address" :href="row.url" :title="row.address_title" target="_blank" rel="noopener">{{ row.name }}.localhost</a>
                <state-pill v-else-if="(column.key === 'state')" :tone="row.pill.tone" :text="row.pill.text"/>
            </template>
            <template #page="{row}">
                <board-page :key="row.name" :board="row.board" :boards="boards" :apps="apps" :machines="machines" :said="(((said !== null) && (said.board === row.name)) ? said : null)" :busy="busy" @change="(part, names) => board_change(row.name, part, names)" @rename="rename(row.board, $event)"/>
            </template>
            <template #actions="{row, ask}">
                <a v-if="(row.url !== null)" class="button board-opens" :href="row.url" :title="row.address_title" target="_blank" rel="noopener"><span>{{ row.opens_said }}</span>↗</a>
                <button type="button" class="danger" :disabled="busy" @click="ask(('Take ' + row.name + ' away, from every machine it is on?'), 'Remove it', () => board_remove(row.board))">Remove…</button>
            </template>
        </data-table>
    </div>
    <div v-if="(ghost !== null)" class="board-ghost" :style="{left: (ghost.left + 'px'), top: (ghost.top + 'px'), width: (ghost.width + 'px')}" aria-hidden="true"><span class="board-act"><board-sign of="grip"/></span><board-cell :item="app_of(ghost.name)"/></div>
</section>
`,
    components: {'board-cell': board_cell, 'board-page': board_page, 'board-palette': board_palette, 'board-sign': board_sign, 'data-table': data_table, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill},
    emits: ['saved'],
    props: {
        state: {type: Object, required: true},
    },
    data: function () {
        // said: what the last change of a board's page came to, {board, part, text, tone, why}
        // (board_page), or null; note, bad: the same of a change made here; ghost: the app being
        // dragged, {name, left, top, width}, or null, and over the board whose row it is over;
        // filter, show: the find box over the table and the chip picked
        return {BOARDS_ICON: CATEGORIES.find(v => v.key === 'boards').icon, boards: copy_of(this.state.boards), busy: false, said: null, note: '', bad: false, ghost: null, over: null, filter: '', show: 'all'};
    },
    computed: {
        apps: function () {
            return this.state.services.map(v => this.app_item(v.name, v.title || v.name)).sort((a, b) => a.title.localeCompare(b.title));
        },
        // By its name, as in the table; what is wrong with it is said beside it
        machines: function () {
            return this.state.remotes.map(v => Object.assign({name: v.name, title: v.name, hint: [v.name, v.title, remote_state_text(v)].filter(vv => vv).join(' · '), icon: machine_icon_of(this.state, v.name)}, SAYS_BY_DOT[remote_dot(v)]));
        },
        // The table's columns, as drawn: the board, how many apps, where, its address, its state
        columns: function () {
            return [
                {key: 'name', label: 'Board', wraps: true},
                {key: 'apps', label: 'Apps', fold: 2},
                {key: 'machines', label: 'Published on', fold: 3},
                {key: 'address', label: 'Address', fold: 1, phone: 'row'},
                {key: 'state', label: 'Status', phone: 'state'},
            ];
        },
        // Every board as its row says it
        rows_all: function () {
            return this.boards.map(v => this.row_of(v));
        },
        // The rows the chip and the find box leave
        rows: function () {
            const words = this.filter.toLowerCase();
            return this.rows_all.filter(v => ((this.show === 'all') || (v.kind === this.show)) && ((words === '') || [v.name].concat(v.board.apps).join(' ').toLowerCase().includes(words)));
        },
        chips: function () {
            const rows = this.rows_all;
            return [
                {value: 'all', label: 'All', dot: '', count: rows.length},
                {value: 'published', label: 'Published', dot: 'running', count: rows.filter(v => v.kind === 'published').length},
                {value: 'draft', label: 'Drafts', dot: 'stopped', count: rows.filter(v => v.kind === 'draft').length},
                {value: 'needs', label: 'Needs you', dot: 'failed', count: rows.filter(v => v.kind === 'needs').length},
            ];
        },
        // The footer: how many boards, apps on them, and on a machine that is away
        foot: function () {
            const rows = this.rows_all;
            const apps = rows.reduce((sum, v) => sum + v.board.apps.length, 0);
            const out = [{text: `${rows.length} ${(rows.length === 1) ? 'board' : 'boards'}`, tone: ''}, {text: `${apps} ${(apps === 1) ? 'app' : 'apps'} on them`, tone: ''}];
            const away = rows.filter(v => v.kind === 'needs').length;
            if (away > 0) {
                out.push({text: `${away} on a machine offline`, tone: 'bad'});
            }
            return out;
        },
    },
    watch: {
        // What serviceman has, once it has it: a change made elsewhere shows here too, unless a
        // save of this page is under way. What was asked for before the last save ended knows
        // nothing of it, and is passed over: the next, a second later, does
        'state.boards': function (value) {
            const is_older = (this.state.asked_at < this.saved_at);
            if ((this.busy === false) && (is_older === false)) {
                this.boards = copy_of(value);
            }
        },
    },
    created: function () {
        // Ends the drag under way; when the last save ended, on the page's clock
        this.drag_end = function () {};
        this.saved_at = 0;
    },
    beforeUnmount: function () {
        this.drag_end();
    },
    methods: {
        // A board as its row says it: its apps by name, or why it is not answered, its state
        row_of: function (board) {
            const away = board.machines.map(v => this.state.remotes.find(vv => vv.name === v)).filter(v => (v !== undefined) && (v.phase !== 'online'));
            const names = board.apps.map(v => this.title_of(v));
            let line = (names.length === 0) ? 'no app yet' : `${names.slice(0, NAMED_MAX).join(', ')}${(names.length > NAMED_MAX) ? ` and ${names.length - NAMED_MAX} more` : ''}`;
            let tone = '';
            let kind = 'published';
            let pill = {tone: 'run', text: 'published'};
            if (board.machines.length === 0) {
                line = 'not published yet';
                kind = 'draft';
                pill = {tone: 'idle', text: 'draft'};
            }
            else if (away.length > 0) {
                const left = away.map(v => v.left_at).filter(v => typeof v === 'number').sort((a, b) => b - a);
                line = (left.length === 0) ? `${away[0].name} not linked` : `not linked since ${clock_of(left[0])}`;
                tone = 'bad';
                kind = 'needs';
                pill = {tone: 'bad', text: 'machine offline'};
            }
            const apps_said = `${board.apps.length} ${(board.apps.length === 1) ? 'app' : 'apps'}`;

            // A browser elsewhere is told where its address opens before it is pressed: nothing
            // answers there but the agents of these machines, each on its own 127.0.0.1
            const url = (board.machines.length === 0) ? null : `http://${board_host(board, board.name)}/`;
            const address_title = `On ${board.machines.join(', ')}, ${url} answers it there, and nowhere else`;
            const where = (board.machines.length < 3) ? board.machines.join(' or ') : `${board.machines[0]} or ${board.machines.length - 1} more`;
            return {name: board.name, board, line, tone, kind, pill, apps_said, url, address_title, opens_said: `Open on ${where}`};
        },
        // A row an app is dragged over is lit
        row_class_of: function (row) {
            const out = (row.tone === 'bad') ? ['dt-bad'] : [];
            if (this.over === row.name) {
                out.push('board-row-over');
            }
            return out;
        },
        app_item: function (name, title) {
            return {name, title, hint: `${title} · ${this.label_of(name)}.localhost`, icon: '', says: '', tone: ''};
        },
        app_of: function (name) {
            return this.apps.find(v => v.name === name) || this.app_item(name, name);
        },
        title_of: function (name) {
            return this.app_of(name).title;
        },
        label_of: function (name) {
            return name.replace(/_/g, '-');
        },
        // A change shown at once, and saved. One made while another is being saved goes with the
        // next write, the newest alone. Refused, the page goes back to what serviceman has, and
        // says why
        save: async function (next, about, words) {
            let kept = this.boards;

            this.boards = next;
            this.changed = {about, words};
            this.say(about, 'Saving…', '');
            if (this.busy) {
                return;
            }
            this.busy = true;
            while (this.boards !== kept) {
                const writing = this.boards;
                const why = await this.write(writing);
                if (why !== '') {
                    const asked = this.changed.about;

                    // A board that was only being made has no page to say it on: it is said here
                    const has_page = (asked !== null) && kept.some(v => v.name === asked.board);
                    this.boards = kept;
                    this.busy = false;
                    this.say(has_page ? asked : null, 'Not saved', why);
                    return;
                }
                kept = writing;
            }
            this.busy = false;
            this.say(this.changed.about, this.changed.words, '');
        },
        // The whole list written: '' once serviceman has it, or why it has not
        write: async function (next) {
            try {
                const answer = await fetch('/api/v1/boards', {method: 'PUT', body: JSON.stringify({boards: next.map(written_of)})});
                if (answer.ok === false) {
                    const said = await answer.json().catch(() => ({error: `serviceman answered ${answer.status}`}));
                    return said.error;
                }
                this.saved_at = performance.now();
                this.$emit('saved');
                return '';
            }
            catch {
                return 'the answer never came back';
            }
        },
        // What a change came to, said where it was made: on a board's page beside what it was of,
        // about {board, part}, or here, null
        say: function (about, text, why) {
            if (about === null) {
                this.said = null;
                this.note = (why === '') ? text : `${text}: ${why}`;
                this.bad = (why !== '');
                return;
            }
            this.said = Object.assign({text, tone: ((why === '') ? 'muted' : 'bad'), why}, about);
            this.note = '';
            this.bad = false;
        },
        // A new board, empty: its page opens, where its apps are dragged onto it
        board_add: async function () {
            const taken = new Set(this.boards.map(v => v.name).concat(this.apps.map(v => this.label_of(v.name))));
            let name = 'apps';
            for (let n = 2; taken.has(name); n++) {
                name = `apps-${n}`;
            }
            page_under.open([name], name);
            await this.save(this.boards.concat([{name, machines: [], apps: [], port: PORT_DEFAULT}]), null, `${name} made`);
            if (this.bad && page_under.is_open([name])) {
                page_under.leave();
            }
        },
        // By its name: the boards are read anew each second, while the question is thought over
        board_remove: function (board) {
            this.save(this.boards.filter(v => v.name !== board.name), null, `${board.name} taken away`);
        },
        // A board's apps or its machines, in the order its page has them now
        board_change: function (name, part, names) {
            this.save(this.boards.map(v => (v.name === name) ? Object.assign({}, v, {[part]: names}) : v), {board: name, part}, 'Saved');
        },
        // Written before it is shown: its page goes on at its new address once it has the name
        rename: async function (board, name) {
            const next = this.boards.map(v => (v.name === board.name) ? Object.assign({}, v, {name}) : v);
            this.busy = true;
            this.say({board: board.name, part: 'name'}, 'Saving…', '');
            const why = await this.write(next);
            this.busy = false;
            if (why !== '') {
                this.say({board: board.name, part: 'name'}, 'Not saved', why);
                return;
            }
            page_under.rename(name);
            this.boards = next;
            this.say({board: name, part: 'name'}, 'Saved', '');
        },
        // On a board's row: last on that board, or where it is on it already
        app_put: function (name, board) {
            const title = this.title_of(name);
            if (board.apps.includes(name)) {
                this.say(null, `${title} is on ${board.name} already`, '');
                return;
            }
            const apps = board.apps.concat([name]);
            this.save(this.boards.map(v => (v.name === board.name) ? Object.assign({}, v, {apps}) : v), null, `${title} is on ${board.name}`);
        },
        press: function (event, name) {
            this.drag_end();
            this.drag_end = drag_follow(event, {
                move: v => this.drag_move(name, v),
                drop: v => this.drag_drop(name, v),
                cancel: () => this.drag_cancel(),
            });
        },
        drag_move: function (name, at) {
            this.ghost = {name, left: at.left, top: at.top, width: at.width};
            this.over = board_at(at.x, at.y);
        },
        drag_drop: function (name, at) {
            const over = board_at(at.x, at.y);
            const board = this.boards.find(v => v.name === over);
            this.drag_cancel();
            if (board !== undefined) {
                this.app_put(name, board);
            }
        },
        drag_cancel: function () {
            this.ghost = null;
            this.over = null;
        },
    },
};

// The board whose row in the table is at this point of the screen: its mark is in the row's
// first cell; null anywhere else
function board_at(x, y)
{
    const under = document.elementFromPoint(x, y);
    const row = (under === null) ? null : under.closest('tr');
    const mark = (row === null) ? null : row.querySelector('.board-row-mark');
    return (mark === null) ? null : mark.dataset.board;
}

function copy_of(boards)
{
    return (Array.isArray(boards) ? boards : []).map(v => ({name: v.name, machines: v.machines.slice(), apps: v.apps.slice(), port: v.port}));
}

// A board as the config file keeps it: the port only where it is not the one every board has
function written_of(board)
{
    const out = {name: board.name, machines: board.machines, apps: board.apps};
    if (board.port !== PORT_DEFAULT) {
        out.port = board.port;
    }
    return out;
}
