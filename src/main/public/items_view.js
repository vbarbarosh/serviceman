import command_copy from './command_copy.js';
import data_table from './data_table.js';
import format_bytes from './format_bytes.js';
import format_count from './format_count.js';
import format_ms from './format_ms.js';
import format_ms_ago from './format_ms_ago.js';
import items_rows from './items_rows.js';
import module_kind from './module_kind.js';

// One kind of a module's items, as its manifest says they are: the list read from the module's
// GET, which answers {items, commands, at}, drawn in the page's data-table. The manifest's kind
// gives the columns and how each is shown (as), the field that names an item (key), what it is
// searched by (search) and what the find box calls it (find: a package), how it stands as a tree
// (tree) or in groups (group), and the order it starts in (sort; a tree's is the order of its
// List). The page draws every module's lists the same way, as the kit's table card every other
// page has: a find box, the chips, Refresh and the commands to copy in its top, a band of headers
// that sort, a tree that folds, the rest asked for past a screenful, a footer of counts. Its
// actions stay in their own column, where a module's rows are changed one click at a time, not
// behind a ⋯.
//
// Props
//     base           the module's GET for the items
//     items          the items, for a module that reads them and changes them itself (a
//                    command's row shown at once, before the machine has done it): then this
//                    reads nothing, and the module has its own Refresh
//     module, kind   whose manifest says what they are, and which of its kinds
//     offline        the machine is away: nothing to read
//     connected_at   changes each time the machine dials back in: a read that failed is tried
//                    again
//     filter         (item) => whether it is shown, for what the module narrows on its own
//                    (chips); filter_name names the one now, so the list starts from a
//                    screenful again when it changes
//     item_key       the field that names an item here, when the module's list is wider
//                    than one machine's (a volume is named on its machine)
//     columns_added  columns of the module's own, beside the manifest's: {at, key, label, …},
//                    `at` the place among them (the machine a volume is on)
//     row_class      (item) => classes of its row, such as dim
//     more           (item, key) => whether that cell has more to say in the row's bar
//     reading        what is said while the list is read, when it takes a while
//     empty          what is said when there is no item at all; with empty_title, the card
//                    says it as the kit's empty state: empty_icon (the inside of a 24x24 svg),
//                    empty_title and it, with slot empty_act
//     empty_busy     true while that is work going on (the module still asking its machines):
//                    a ring turns in front of it
//     none_shown     what is said when the module's filter leaves none
//     head           false for a table with no row of column headers
//     actions_label  the header of the actions' column
//     pick           (item) => the page shows the item whole, its own way: a click on its row
//                    picks it, and opens or closes the branch it heads; no mark down the left
//                    edge, no details under a row. picked is the key of the one picked
//     title          the card's own title, in a band over its tools, with its count
//     group_cells    the last columns a group's own row keeps as cells of its own, in line with
//                    its items' ('actions' among them for its actions), drawn by the slots
//                    group-<key> and group_actions: a project's total under its containers'
//                    sizes; its head takes the columns before them
//
// Slots
//     tools          {items, known}: the module's own buttons, after the filter; chips that
//                    pick one of several go in a span.dt-chips, joined as the kit's. known is
//                    false until the list was read once: a chip says no count before that
//     summary        {items, matches, answer}: what the whole list comes to, under the tools
//                    (a bar of what a disk holds); matches is how many the filter typed lets
//                    through, null with none typed
//     foot           {items, matches, answer}: the card's footer, its counts in a line
//     cell-<key>     {item, row, more}: a cell the module draws itself, in place of its `as`
//     head_acts      what the band of the card's title holds at its end: New volume
//     empty_act      the primary action of the card's empty state
//     group_head     {group}: a group's own row, across the table, its items under it
//     group-<key>    {group}: a cell of a group's own row, for a column of group_cells
//     group_actions  {group, ask}: a group's actions, where group_cells names them
//     actions        {item, ask}, details {item}, below {item}: as data-table's
//
// Emits: answer(outcome), each time the list is read, for what else the module shows of it

// A list this long is read at a glance; a longer one gets a find box
const SEARCH_FROM = 10;
// Rows drawn before the rest are asked for: a machine's packages are a few thousand
const AT_ONCE = 300;

const items_view = {
    template: `
<div class="items-view card list-card">
    <div v-if="(title !== '')" class="card-head"><h2>{{ title }} <span v-if="read_once" class="muted">{{ all.length }}</span></h2><slot name="head_acts"/></div>
    <div v-if="tools_shown" class="list-tools">
        <input v-if="searched" v-model.trim="query" type="search" class="find-box" :placeholder="find_said" :title="searched_said" spellcheck="false" :aria-label="(find_said + ': ' + searched_said)">
        <slot name="tools" :items="all" :known="read_once"/>
        <span class="list-right">
            <span v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')"><span v-if="busy" class="spin"/>{{ note }}</span>
            <span v-if="(is_tree && list_able)" class="seg">
                <button type="button" :class="{on: (sort === null)}" title="Each under the one it belongs to" @click="sort = null">Tree</button>
                <button type="button" :class="{on: (sort !== null)}" title="One list, sorted by a column: click its header" @click="list_show">List</button>
            </span>
            <button v-if="fold_shown" type="button" @click="fold_all">{{ (folded ? 'Unfold all' : 'Fold all') }}</button>
            <template v-if="(items === null)">
                <button type="button" class="icon-button" title="Refresh" aria-label="Refresh" :disabled="(busy || offline || (kind_now === null))" @click="read"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg></button>
                <command-copy :commands="commands"/>
            </template>
        </span>
    </div>
    <div class="list-band"><slot name="summary" :items="all" :matches="matches" :answer="answer"/></div>
    <div v-if="(none_at_all && (empty_busy === false) && (empty_title !== ''))" class="dt-empty-big">
        <span class="dt-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="empty_icon"/></span>
        <h3>{{ empty_title }}</h3>
        <p>{{ empty }}</p>
        <slot name="empty_act"/>
    </div>
    <p v-else-if="none_at_all" class="muted list-empty"><span v-if="empty_busy" class="spin"/>{{ empty }}</p>
    <data-table v-if="((kind_now !== null) && (all.length > 0))" :key="list_key" class="dt-banded" :columns="table_columns" :rows="rows" :row_key="v => v.key" :more="cell_more" :row_class="row_classes" :depth="(is_tree ? (v => v.depth) : null)" :branch="(is_tree ? branch_of : null)" :acts="v => ((v.group === null) || group_cells.includes('actions'))" :limit="AT_ONCE" :sort="sort" :head="head" :actions_label="actions_label" :empty="matches_none" :on_row="((pick === null) ? null : row_pick)" :marks="(pick === null)" :chosen="((pick === null) ? null : (v => ((picked !== null) && (String(v.key) === String(picked)))))" @sort="sort_by" @branch="branch_toggle">
        <template #cell="{row, column, more}">
            <template v-if="(row.group !== null)">
                <div v-if="(column === table_columns[0])" class="iv-group-head"><slot name="group_head" :group="row.group">{{ row.group }}</slot></div>
                <slot v-else :name="('group-' + column.key)" :group="row.group"/>
            </template>
            <slot v-else :name="('cell-' + column.key)" :item="row.item" :row="row" :more="more">
                <template v-if="none_of(row.item, column)"><span class="muted">{{ column.none }}</span></template>
                <code v-else-if="(column.as === 'code')" :class="{muted: column.muted}">{{ row.item[column.key] }}</code>
                <span v-else-if="(column.as === 'bytes')" :class="{muted: column.muted}">{{ format_bytes(row.item[column.key]) }}</span>
                <span v-else-if="(column.as === 'count')" :class="{muted: column.muted}">{{ format_count(row.item[column.key]) }}</span>
                <span v-else-if="(column.as === 'duration')" :class="{muted: column.muted}">{{ format_ms(row.item[column.key]) }}</span>
                <span v-else-if="(column.as === 'ago')" :class="{muted: column.muted}" :title="new Date(row.item[column.key]).toLocaleString()">{{ format_ms_ago(Date.now() - row.item[column.key]) }}</span>
                <span v-else-if="(column.as === 'percent')" class="load">
                    <span class="meter" :class="level_of(row.item[column.key]/full_of(column), column)"><i :style="{width: (bar_of(row.item[column.key]/full_of(column)) + '%')}"></i></span>
                    {{ row.item[column.key].toFixed(1) }}%
                </span>
                <template v-else-if="(column.as === 'share')">
                    <span class="iv-share">
                        <span class="meter" :class="level_of(share_of(row.item, column), column)"><i :style="{width: (bar_of(share_of(row.item, column)) + '%')}"></i></span>
                        <span>{{ Math.round(share_of(row.item, column)*100) }}%</span>
                    </span>
                    <div class="muted">{{ unit_text(row.item[column.key], column) }} of {{ unit_text(row.item[column.of], column) }}</div>
                </template>
                <span v-else-if="(column.as === 'flag')" :class="{muted: (row.item[column.key] !== true)}">{{ ((row.item[column.key] === true) ? column.yes : column.no) }}</span>
                <span v-else :class="{muted: column.muted}">{{ row.item[column.key] }}</span>
            </slot>
            <span v-if="((row.group === null) && (column === table_columns[0]) && (row.hidden > 0))" class="muted"> +{{ row.hidden }}</span>
        </template>
        <template v-if="($slots.actions !== undefined)" #actions="{row, ask}"><slot v-if="(row.group === null)" name="actions" :item="row.item" :ask="ask"/><slot v-else name="group_actions" :group="row.group" :ask="ask"/></template>
        <template v-if="($slots.details !== undefined)" #details="{row}"><slot v-if="(row.group === null)" name="details" :item="row.item"/></template>
        <template v-if="($slots.below !== undefined)" #below="{row}"><slot v-if="(row.group === null)" name="below" :item="row.item"/></template>
    </data-table>
    <div class="dt-foot list-foot"><slot name="foot" :items="all" :matches="matches" :answer="answer"/></div>
</div>
`,
    components: {'command-copy': command_copy, 'data-table': data_table},
    props: {
        base: {type: String, default: ''},
        items: {type: Array, default: null},
        module: {type: String, required: true},
        kind: {type: String, default: ''},
        offline: {type: Boolean, default: false},
        connected_at: {type: Number, default: null},
        filter: {type: Function, default: null},
        filter_name: {type: String, default: ''},
        item_key: {type: String, default: null},
        columns_added: {type: Array, default: () => []},
        row_class: {type: Function, default: null},
        more: {type: Function, default: null},
        reading: {type: String, default: 'reading…'},
        empty: {type: String, default: 'Nothing here.'},
        empty_busy: {type: Boolean, default: false},
        none_shown: {type: String, default: 'Nothing here matches.'},
        head: {type: Boolean, default: true},
        actions_label: {type: String, default: ''},
        pick: {type: Function, default: null},
        picked: {default: null},
        group_cells: {type: Array, default: () => []},
        title: {type: String, default: ''},
        empty_icon: {type: String, default: ''},
        empty_title: {type: String, default: ''},
    },
    emits: ['answer'],
    data: function () {
        // `closed` is the branches folded, by key: a read that brings the same tree back keeps
        // them. `sort` is {key, down}, or null for the tree, or for the order the list came in.
        return {AT_ONCE, kind_now: null, read_items: [], answer: null, commands: undefined, read_once: false, note: '', bad: false, busy: false, query: '', sort: null, closed: {}};
    },
    computed: {
        all: function () {
            return (this.items === null) ? this.read_items : this.items;
        },
        // Read, and nothing at all there, not nothing that matches
        none_at_all: function () {
            return (this.kind_now !== null) && this.read_once && (this.all.length === 0) && (this.bad === false);
        },
        // The tools of a list it reads, or of one given that has something to offer: a find box,
        // a tree's folds beside it, the module's own buttons
        tools_shown: function () {
            return (this.items === null) || this.searched || (this.$slots.tools !== undefined) || (this.note !== '');
        },
        // The kind as this list stands: keyed as the module says, with the module's own columns
        kind_here: function () {
            const columns = this.kind_now.columns.slice();
            for (const added of this.columns_added) {
                columns.splice(added.at, 0, added);
            }
            return Object.assign({}, this.kind_now, {columns}, (this.item_key === null) ? {} : {key: this.item_key});
        },
        // A cell with nothing to say is left out of the row's bar, unless its column says
        // what nothing is
        // A group's row is its first cell across the table, the actions' cell too, but for the
        // cells it keeps of its own (group_cells)
        table_columns: function () {
            const view = this;
            const keys = this.kind_here.columns.map(v => v.key).concat((this.$slots.actions === undefined) ? [] : ['actions']);
            function group_spread(row) {
                return (row.group === null) ? null : keys.slice(1).filter(v => (view.group_cells.includes(v) === false));
            }
            return this.kind_here.columns.map(function (column, i) {
                const as = module_kind.AS.includes(column.as) ? column.as : 'text';
                const spread = (i === 0) ? group_spread : undefined;
                return Object.assign({}, column, {as, spread, hide: v => ((v.group !== null) || (view.none_of(v.item, column) && (column.none === undefined)))});
            });
        },
        // A tree of its own items, or of the groups they stand in
        is_tree: function () {
            return (this.kind_now !== null) && ((this.kind_now.tree !== undefined) || (this.kind_now.group !== undefined));
        },
        // Whether the tree has a list beside it: a column to sort it by
        list_able: function () {
            return (this.kind_now.sort !== undefined) || this.kind_now.columns.some(v => (v.sort === true));
        },
        // A find box where there is something to find: a list longer than a glance, and any tree,
        // beside its folds
        searched: function () {
            if ((this.kind_now === null) || (this.kind_now.search === undefined)) {
                return false;
            }
            return (this.all.length > (this.is_tree ? 0 : SEARCH_FROM)) || (this.query !== '');
        },
        matches: function () {
            return (this.query === '') ? null : this.rows.filter(v => ((v.group === null) && (v.dim === false))).length;
        },
        // "Find a process"
        find_said: function () {
            return `Find ${this.kind_now.find}`;
        },
        // "in Command, User and PID": the fields it is looked for in, by their columns' headers
        searched_said: function () {
            const names = this.kind_now.search.map(v => this.kind_now.columns.find(vv => (vv.key === v))).filter(v => (v !== undefined)).map(v => v.label);
            return `in ${(names.length < 2) ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`}`;
        },
        shown: function () {
            return (this.filter === null) ? this.all : this.all.filter(this.filter);
        },
        rows: function () {
            if (this.kind_now === null) {
                return [];
            }
            return items_rows(this.shown, this.kind_here, {query: this.query, sort: this.sort, closed: this.closed});
        },
        // A branch folds only in the whole tree: a filtered one shows every match
        foldable: function () {
            return this.is_tree && (this.sort === null) && (this.query === '');
        },
        fold_shown: function () {
            return this.foldable && this.rows.some(v => (v.children > 0));
        },
        // Whether the button folds or unfolds: with nothing open below the roots, it unfolds
        folded: function () {
            return this.rows.every(v => (v.children === 0) || (this.closed[v.key] === true));
        },
        // A screenful first, the rest when asked: a new filter or order starts from a screenful
        list_key: function () {
            return JSON.stringify([this.query, this.sort, this.filter_name]);
        },
        matches_none: function () {
            return (this.query === '') ? this.none_shown : `Nothing matches “${this.query}”.`;
        },
    },
    watch: {
        connected_at: function () {
            if (this.bad && (this.offline === false)) {
                this.read();
            }
        },
    },
    methods: {
        format_bytes,
        format_count,
        format_ms,
        format_ms_ago,
        read: async function () {
            if (this.busy) {
                return;
            }
            this.busy = true;
            this.report(this.reading, false);
            try {
                if (this.kind_now === null) {
                    const kind = await module_kind(this.module, this.kind);
                    this.sort = ((kind.tree !== undefined) || (kind.sort === undefined)) ? null : kind.sort;
                    this.kind_now = kind;
                }
                if (this.items !== null) {
                    this.read_once = true;
                    this.report('', false);
                    return;
                }
                const answer = await fetch(this.base, {cache: 'no-store'});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.report(outcome.error, true);
                    return;
                }
                const first = (this.read_once === false);
                this.read_items = Array.isArray(outcome) ? outcome : outcome.items;
                this.answer = outcome;
                this.commands = outcome.commands;
                this.read_once = true;
                if (first) {
                    this.closed_from_start();
                }
                this.$emit('answer', outcome);
                this.report(`read ${new Date().toLocaleTimeString()}`, false);
            }
            catch (error) {
                this.report((error instanceof TypeError) ? 'the answer never came back' : error.message, true);
            }
            finally {
                this.busy = false;
            }
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
        // Whether a cell has nothing to say: no value, an empty one, or no whole to be a share of
        none_of: function (item, column) {
            return is_none(item[column.key]) || ((column.of !== undefined) && is_none(item[column.of]));
        },
        full_of: function (column) {
            return (column.full === undefined) ? 100 : column.full;
        },
        share_of: function (item, column) {
            return (item[column.of] > 0) ? item[column.key]/item[column.of] : 0;
        },
        // A bar is never so thin it reads as nothing, nor past its end
        bar_of: function (share) {
            return Math.max(2, Math.min(100, share*100));
        },
        // How full a bar is: amber from the first of its levels, red from the second
        level_of: function (share, column) {
            const levels = Array.isArray(column.levels) ? column.levels : [0.5, 0.9];
            if (share >= levels[1]) {
                return 'full';
            }
            return (share >= levels[0]) ? 'filling' : '';
        },
        unit_text: function (value, column) {
            return (column.unit === 'count') ? format_count(value) : format_bytes(value);
        },
        // A cell cut to its row reads whole in the row's bar, when it is long enough to
        // have been cut
        cell_more: function (row, key) {
            if ((this.more !== null) && this.more(row.item, key)) {
                return true;
            }
            const column = this.table_columns.find(v => (v.key === key));
            return (column.clip === true) && (String(row.item[key]).length > 40);
        },
        row_classes: function (row) {
            if (row.group !== null) {
                return ['iv-group'];
            }
            const classes = (this.row_class === null) ? [] : [].concat(this.row_class(row.item) || []);
            return row.dim ? classes.concat(['dim']) : classes;
        },
        // A header sorts by its column; again, the other way. Figures start from the biggest.
        sort_by: function (key) {
            if ((this.sort !== null) && (this.sort.key === key)) {
                this.sort = {key, down: (this.sort.down === false)};
                return;
            }
            const first = this.all.find(v => (v[key] !== null) && (v[key] !== undefined));
            this.sort = {key, down: ((first !== undefined) && (typeof first[key] === 'number'))};
        },
        // The list beside the tree, in the kind's order: the heaviest first, for processes
        list_show: function () {
            if (this.sort !== null) {
                return;
            }
            const column = this.kind_now.columns.find(v => (v.sort === true));
            if (this.kind_now.sort !== undefined) {
                this.sort = this.kind_now.sort;
            }
            else if (column !== undefined) {
                this.sort_by(column.key);
            }
        },
        // A branch's mark: open or closed where it can fold, none where it cannot
        branch_of: function (row) {
            if ((row.children === 0) || (this.foldable === false)) {
                return null;
            }
            return (this.closed[row.key] === true) ? 'closed' : 'open';
        },
        // A click on a row picks it for the page, and opens what it heads, or closes it
        row_pick: function (row) {
            if (row.group !== null) {
                return;
            }
            this.branch_toggle(row);
            this.pick(row.item);
        },
        branch_toggle: function (row) {
            if ((row.children === 0) || (this.foldable === false)) {
                return;
            }
            if (this.closed[row.key] === true) {
                delete this.closed[row.key];
            }
            else {
                this.closed[row.key] = true;
            }
        },
        // A tree whose kind says how many levels start open (tree.open) shows those alone at
        // first, every branch below folded and a click away; a read again keeps what was opened
        closed_from_start: function () {
            const tree = this.kind_here.tree;
            if ((tree === undefined) || (typeof tree.open !== 'number')) {
                return;
            }
            const closed = {};
            for (const row of items_rows(this.shown, this.kind_here, {query: '', sort: null, closed: {}})) {
                if ((row.depth >= tree.open) && (row.children > 0)) {
                    closed[row.key] = true;
                }
            }
            this.closed = closed;
        },
        // Everything at once, both ways: folded, the tree is its roots; unfolded, all of it
        fold_all: function () {
            if (this.folded) {
                this.closed = {};
                return;
            }
            const closed = {};
            for (const row of items_rows(this.shown, this.kind_here, {query: '', sort: null, closed: {}})) {
                closed[row.key] = true;
            }
            this.closed = closed;
        },
    },
    mounted: function () {
        this.read();
    },
};

function is_none(value)
{
    return (value === null) || (value === undefined) || (value === '') || (Array.isArray(value) && (value.length === 0));
}

export default items_view;
