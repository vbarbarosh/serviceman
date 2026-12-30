import clock_of from './clock_of.js';
import command_copy from './command_copy.js';
import data_table from './data_table.js';
import format_bytes from './format_bytes.js';
import format_count from './format_count.js';
import format_ms from './format_ms.js';
import format_ms_ago from './format_ms_ago.js';
import items_rows from './items_rows.js';
import module_kind from './module_kind.js';
import moment_of from './moment_of.js';
import page_under from './page_under.js';
import unread_note from './unread_note.js';

// One kind of a module's items, as its manifest says they are: the list read from the module's
// GET, which answers {items, commands, at}, drawn in the page's data-table. The manifest's kind
// gives the columns and how each is shown (as), the field that names an item (key), what it is
// searched by (search) and what the find box calls it (find: a package), how it stands as a tree
// (tree) or in groups (group), and the order it starts in (sort; a tree's is the order of its
// List). The page draws every module's lists the same way, as the kit's table card every other
// page has: a find box, the chips, Refresh and the commands to copy in its top, a band of headers
// that sort, a tree that folds, the rest asked for past a screenful, a footer of counts. Its
// actions stay in their own column, where a module's rows are changed one click at a time, and go
// behind a ⋯ only where they do not fit. A click on a row goes a level in, to the item's own page
// at its own address.
//
// Props
//     base           the module's GET for the items
//     items          the items, for a module that reads them and changes them itself (a
//                    command's row shown at once, before the machine has done it): then this
//                    reads nothing, and the module has its own Refresh
//     known          false until the module has read the items it gives: till then none are said
//                    to be missing
//     module, kind   whose manifest says what they are, and which of its kinds
//     offline        the machine is away: nothing to read
//     connected_at   changes each time the machine dials back in: a read that failed is tried
//                    again
//     live           true where the module has it read again while it is looked at (read_again).
//                    While a hand is on the rows, they stay where they are and the numbers in
//                    them go on
//     filter         (item) => whether it is shown, for what the module narrows on its own
//                    (chips); filter_name names the one now, so the list starts from a
//                    screenful again when it changes
//     item_key       the field that names an item here, when the module's list is wider
//                    than one machine's (a volume is named on its machine)
//     columns_added  columns of the module's own, beside the manifest's: {at, key, label, …},
//                    `at` the place among them (the machine a volume is on)
//     row_class      (item) => classes of its row, such as dim
//     under          where its items' pages are in the address, after the page's own: [] where
//                    the list is the page's one, ['images'] for one of several
//     name_of        (item) => what the crumbs call it; its first column's words when not said
//     says_of        (item) => the line under its name on its page, {text, tone} as data-table's
//     step           (item) => what the address calls it, where its key reads badly there; two
//                    items it calls the same keep their keys
//     opens          (item) => whether it has a page, where some have none (one being made)
//     state          the key of the column that says how it stands, beside its name on its page
//     said, said_bad  what the module says of the last thing done, bad when it went wrong: said
//                    on the item's page too, which covers the module's own line
//     gone           what the page of an item says once the item has left the list: the page stays,
//                    with what was last read of it
//     reading        what is said while the list is read, when it takes a while
//     empty          what is said when there is no item at all; with empty_title, the card
//                    says it as the kit's empty state: empty_icon (the inside of a 24x24 svg),
//                    empty_title and it, with slot empty_act
//     empty_busy     true while that is work going on (the module still asking its machines):
//                    a ring turns in front of it
//     none_shown     what is said when the module's filter leaves none
//     head           false for a table with no row of column headers
//     actions_label  the header of the actions' column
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
//     cell-<key>     {item, row, more}: a cell the module draws itself, in place of its `as`;
//                    more is true on the item's page, where there is room for the whole of it
//     head_acts      what the band of the card's title holds after it: New volume
//     empty_act      the primary action of the card's empty state
//     group_head     {group}: a group's own row, across the table, its items under it
//     group-<key>    {group}: a cell of a group's own row, for a column of group_cells
//     group_actions  {group, ask}: a group's actions, where group_cells names them
//     actions        {item, ask}, details {item}, page {item}, below {item}: as data-table's
//
// Emits: answer(outcome), each time the list is read, for what else the module shows of it
// Methods
//     item_open(item)    a level in to its page, for a button of the module's own
//     read_again()       the list once more, its tools saying nothing of it until it is there

// A list this long is read at a glance; a longer one gets a find box
const SEARCH_FROM = 10;
// Rows drawn before the rest are asked for: a machine's packages are a few thousand
const AT_ONCE = 300;

const items_view = {
    template: `
<div class="items-view card list-card" @pointerover="pointer_over" @pointerleave="over = false">
    <div v-if="(title !== '')" class="card-head"><h2>{{ title }} <span v-if="read_once" class="muted">{{ all.length }}</span></h2><slot name="head_acts"/></div>
    <div v-if="tools_shown" class="list-tools">
        <input v-if="searched" v-model.trim="query" type="search" class="find-box" :placeholder="find_said" :title="searched_said" spellcheck="false" :aria-label="(find_said + ': ' + searched_said)">
        <slot name="tools" :items="all" :known="read_once"/>
        <span class="list-right">
            <span v-if="live" class="muted rows-still" :class="{on: rows_stand}" title="While you point at the rows they stay where they are, and the numbers in them go on. What started since comes once you point elsewhere.">rows held still</span>
            <span v-if="(read_once && (note !== ''))" :class="(bad ? 'bad' : 'muted')"><span v-if="busy" class="spin"/>{{ note }}</span>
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
    <unread-note v-if="((read_once === false) && (busy || bad))" :reading="reading" :trouble="(bad ? ('The ' + (kind || module) + ' could not be read: ' + note) : '')" :under="under" @again="read"/>
    <div class="list-band"><slot name="summary" :items="all" :matches="matches" :answer="answer"/></div>
    <div v-if="(none_at_all && (empty_busy === false) && (empty_title !== ''))" class="dt-empty-big">
        <span class="dt-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="empty_icon"/></span>
        <h3>{{ empty_title }}</h3>
        <p>{{ empty }}</p>
        <slot name="empty_act"/>
    </div>
    <p v-else-if="none_at_all" class="muted list-empty"><span v-if="empty_busy" class="spin"/>{{ empty }}</p>
    <data-table v-if="(kind_now !== null)" v-show="(all.length > 0)" :key="list_key" class="dt-banded" :columns="table_columns" :rows="rows" :rows_all="rows_all" :known="known_now" :row_key="row_key" :under="under" :name_of="row_name" :says_of="row_says" :opens="row_opens" :note="note_said" :note_bad="(bad || said_bad)" :row_class="row_classes" :depth="(is_tree ? (v => v.depth) : null)" :branch="(branched ? branch_of : null)" :acts="v => ((v.group === null) || group_cells.includes('actions'))" :limit="AT_ONCE" :sort="sort" :head="head" :actions_label="actions_label" :empty="matches_none" @sort="sort_by" @branch="branch_toggle">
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
                <span v-else-if="(column.as === 'ago')" :class="{muted: column.muted}" :title="moment_of(row.item[column.key])">{{ format_ms_ago(Date.now() - row.item[column.key]) }}</span>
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
        <template v-if="($slots.details !== undefined)" #details="{row}"><slot name="details" :item="row.item"/></template>
        <template v-if="($slots.page !== undefined)" #page="{row}"><slot name="page" :item="row.item"/></template>
        <template v-if="($slots.below !== undefined)" #below="{row}"><slot v-if="(row.group === null)" name="below" :item="row.item"/></template>
    </data-table>
    <div class="dt-foot list-foot"><slot name="foot" :items="all" :matches="matches" :answer="answer"/></div>
</div>
`,
    components: {'command-copy': command_copy, 'data-table': data_table, 'unread-note': unread_note},
    props: {
        base: {type: String, default: ''},
        items: {type: Array, default: null},
        known: {type: Boolean, default: true},
        module: {type: String, required: true},
        kind: {type: String, default: ''},
        offline: {type: Boolean, default: false},
        connected_at: {type: Number, default: null},
        live: {type: Boolean, default: false},
        filter: {type: Function, default: null},
        filter_name: {type: String, default: ''},
        item_key: {type: String, default: null},
        columns_added: {type: Array, default: () => []},
        row_class: {type: Function, default: null},
        under: {type: Array, default: () => []},
        name_of: {type: Function, default: null},
        says_of: {type: Function, default: null},
        step: {type: Function, default: null},
        opens: {type: Function, default: null},
        state: {type: String, default: ''},
        said: {type: String, default: ''},
        said_bad: {type: Boolean, default: false},
        gone: {type: String, default: 'It is not in the list any more: this is what was last read of it.'},
        reading: {type: String, default: 'reading…'},
        empty: {type: String, default: 'Nothing here.'},
        empty_busy: {type: Boolean, default: false},
        none_shown: {type: String, default: 'Nothing here matches.'},
        head: {type: Boolean, default: true},
        actions_label: {type: String, default: ''},
        group_cells: {type: Array, default: () => []},
        title: {type: String, default: ''},
        empty_icon: {type: String, default: ''},
        empty_title: {type: String, default: ''},
    },
    emits: ['answer'],
    data: function () {
        // `closed` is the branches folded, by key, false for one that was opened: a read that
        // brings the same tree back keeps them. `sort` is {key, down}, or null for the tree, or
        // for the order the list came in. `over` is true while a pointer is over the rows, `held`
        // is the rows a hand was on at the last read, `kept` the row whose page was open then, and
        // `quiet` is true as a read begins that the tools say nothing of (read_again).
        return {AT_ONCE, kind_now: null, read_items: [], answer: null, commands: undefined, read_once: false, note: '', bad: false, busy: false, query: '', sort: null, closed: {}, over: false, held: null, kept: null, quiet: false};
    },
    computed: {
        all: function () {
            return (this.items === null) ? this.read_items : this.items;
        },
        // Read, and nothing at all there, not nothing that matches
        none_at_all: function () {
            return (this.kind_now !== null) && this.read_once && this.known && (this.all.length === 0) && (this.bad === false);
        },
        // The tools of a list it reads, or of one given that has something to offer: a find box,
        // a tree's folds beside it, the module's own buttons
        tools_shown: function () {
            return (this.items === null) || this.searched || (this.$slots.tools !== undefined);
        },
        // Whether what the address names can be looked for in it: read, and not being read for
        // the first time
        known_now: function () {
            return this.read_once && this.known && (this.empty_busy === false);
        },
        // Every item as a row, whatever is typed, folded or filtered away, for the one whose page
        // is open: it stays open. Made only then.
        rows_all: function () {
            if ((this.kind_now === null) || (page_under.at.length <= this.under.length) || (page_under.holds(this.under) === false)) {
                return null;
            }
            const rows = items_rows(this.all, this.kind_here, {query: '', sort: null, closed: {}});

            // One that left the list with its page open stays on it
            return ((this.kept === null) || rows.some(v => v.key === this.kept.key)) ? rows : rows.concat([this.kept]);
        },
        // The row whose page is open; null for none
        row_open: function () {
            return (this.rows_all || []).find(v => page_under.step_of(this.row_key(v)) === page_under.at[this.under.length]) || null;
        },
        // The words two items share in the address: those keep their keys there
        steps_shared: function () {
            const seen = new Set();
            const out = new Set();
            for (const item of ((this.step === null) ? [] : this.all)) {
                const step = this.step(item);
                if (seen.has(step)) {
                    out.add(step);
                }
                seen.add(step);
            }
            return out;
        },
        // What an item's page says under its head: why the list was not read, or the module's word
        note_said: function () {
            if (this.bad) {
                return this.note;
            }
            return ((this.kept !== null) && (this.row_open === this.kept)) ? this.gone : this.said;
        },
        // The kind as this list stands: keyed as the module says, with the module's own columns
        kind_here: function () {
            const columns = this.kind_now.columns.slice();
            for (const added of this.columns_added) {
                columns.splice(added.at, 0, added);
            }
            return Object.assign({}, this.kind_now, {columns}, (this.item_key === null) ? {} : {key: this.item_key});
        },
        // A cell with nothing to say is left out of the item's page, unless its column says what
        // nothing is. A group's row is its first cell across the table, the actions' cell too,
        // but for the cells it keeps of its own (group_cells)
        table_columns: function () {
            const view = this;
            const keys = this.kind_here.columns.map(v => v.key).concat((this.$slots.actions === undefined) ? [] : ['actions']);
            function group_spread(row) {
                return (row.group === null) ? null : keys.slice(1).filter(v => (view.group_cells.includes(v) === false));
            }
            return this.kind_here.columns.map(function (column, i) {
                const as = module_kind.AS.includes(column.as) ? column.as : 'text';
                const spread = (i === 0) ? group_spread : undefined;
                const phone = (column.key === view.state) ? 'state' : undefined;
                return Object.assign({}, column, {as, spread, phone, hide: v => ((v.group !== null) || (view.none_of(v.item, column) && (column.none === undefined)))});
            });
        },
        // A tree of its own items, or of the groups they stand in
        is_tree: function () {
            return (this.kind_now !== null) && ((this.kind_now.tree !== undefined) || (this.kind_now.group !== undefined));
        },
        // Whether any row has something under it: with none, no room is kept for a branch's mark
        // before each name
        branched: function () {
            return this.rows.some(v => (v.children > 0));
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
            if (this.rows_stand) {
                return rows_renewed(this.held.rows, this.all, this.kind_here);
            }
            return items_rows(this.shown, this.kind_here, {query: this.query, sort: this.sort, closed: this.closed});
        },
        // Whether the rows are the ones a hand was on when the list was last read. Another search
        // or order is given at once
        rows_stand: function () {
            return (this.held !== null) && (this.held.list_key === this.list_key);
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
        moment_of,
        read: async function () {
            if (this.busy) {
                return;
            }
            if (this.quiet === false) {
                this.busy = true;
                this.report(this.reading, false);
            }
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
                this.kept = this.row_open;
                this.held = (this.read_once && this.hand_on_rows()) ? {list_key: this.list_key, rows: this.rows} : null;
                this.read_items = Array.isArray(outcome) ? outcome : outcome.items;
                this.answer = outcome;
                this.commands = outcome.commands;
                this.read_once = true;
                if (this.is_tree) {
                    this.closed_from_start();
                }
                this.$emit('answer', outcome);
                this.report(`read ${clock_of(Date.now(), Date.now(), {seconds: true})}`, false);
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
        // Not asked for by hand: what the tools say stays until the answer is there
        read_again: async function () {
            if (this.busy || this.offline) {
                return;
            }
            this.quiet = true;
            const reading = this.read();
            this.quiet = false;
            await reading;
        },
        // Over a row, or over the list's head or tools. A finger is there only while it touches:
        // the row it tapped last says nothing, though it stays hovered (:hover) long after
        pointer_over: function (event) {
            this.over = (event.target.closest('tbody') !== null);
        },
        hand_on_rows: function () {
            return this.over || (this.$el.querySelector('tbody :focus-visible') !== null);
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
        // What the address and the table know a row by
        row_key: function (row) {
            const step = ((this.step === null) || (row.group !== null)) ? '' : this.step(row.item);
            return ((step === '') || this.steps_shared.has(step)) ? row.key : step;
        },
        row_name: function (row) {
            if (row.group !== null) {
                return String(row.group);
            }
            return (this.name_of === null) ? String(row.item[this.table_columns[0].key]) : this.name_of(row.item);
        },
        row_says: function (row) {
            return ((row.group !== null) || (this.says_of === null)) ? {text: '', tone: ''} : this.says_of(row.item);
        },
        item_open: function (item) {
            const row = {item, key: [].concat(this.kind_here.key).map(v => String(item[v])).join(' '), group: null};
            page_under.open(this.under.concat([page_under.step_of(this.row_key(row))]), this.row_name(row));
        },
        // A group's row heads its items, and has no page
        row_opens: function (row) {
            return (row.group === null) && ((this.opens === null) || this.opens(row.item));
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
        branch_toggle: function (row) {
            if ((row.children === 0) || (this.foldable === false)) {
                return;
            }
            this.held = null;
            this.closed[row.key] = (this.closed[row.key] !== true);
        },
        // A tree whose kind says how many levels start open (tree.open) shows those alone at
        // first, every branch below folded and a click away; a read again keeps what was opened,
        // and a branch that comes with it starts folded too
        closed_from_start: function () {
            const tree = this.kind_here.tree;
            if ((tree === undefined) || (typeof tree.open !== 'number')) {
                return;
            }
            for (const row of items_rows(this.shown, this.kind_here, {query: '', sort: null, closed: {}})) {
                if ((row.depth >= tree.open) && (row.children > 0) && (this.closed[row.key] === undefined)) {
                    this.closed[row.key] = true;
                }
            }
        },
        // Everything at once, both ways: folded, the tree is its roots; unfolded, all of it
        fold_all: function () {
            const fold = (this.folded === false);
            const closed = {};
            for (const row of items_rows(this.shown, this.kind_here, {query: '', sort: null, closed: {}})) {
                closed[row.key] = fold;
            }
            this.held = null;
            this.closed = closed;
        },
    },
    mounted: function () {
        this.read();
    },
};

// The same rows with what was read since: none comes, goes or moves, and one whose item is gone
// keeps it, dimmed
function rows_renewed(rows, items, kind)
{
    const found = new Map(items_rows(items, kind, {query: '', sort: {key: '', down: false}, closed: {}}).map(v => [v.key, v.item]));
    return rows.map(v => (v.group !== null) ? v : Object.assign({}, v, {item: found.get(v.key) || v.item, dim: v.dim || (found.has(v.key) === false)}));
}

function is_none(value)
{
    return (value === null) || (value === undefined) || (value === '') || (Array.isArray(value) && (value.length === 0));
}

export default items_view;
