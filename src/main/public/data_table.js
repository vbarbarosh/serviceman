import fold_table from './fold_table.js';
import scroller_of from './scroller_of.js';

import {Comment, Fragment} from 'vue';

// The one table of every page: the same look and the same behaviour wherever a list of things
// is shown. Columns that do not fit fold away, the least needed first (fold_table). A click on a
// row that has more to show, anywhere but its links, buttons and boxes, shows it whole in a
// window over the page: every column, what folded and what has more to say, and its actions at
// its foot, so the rows stay where they were clicked; its head and its foot stay in view as what
// is between them scrolls. Close, Esc or a click beside it puts the window away. No mark down
// the left edge, no details opening under a row. Actions sit last, one style for all, and fold
// into the window on a narrow screen.
//
// Props
//     columns    [{key, label, fold, wraps, clip, align, sort, hide, spread}]: fold a number, the
//                lowest folds first, or absent for a column that never folds; wraps for a name
//                that may wrap; clip for one line cut with … (the whole text opens under the
//                row); align 'right' for figures; sort for a header that sorts on a click;
//                hide(row) for a cell with nothing to say, left out of the details when its
//                column folds; a column with nothing to say in any row is left out, header
//                and all; spread(row) for the keys of the columns after it that the cell
//                takes over in that row, the ones of them shown (fold_table): a note written
//                across a row's empty cells, those cells left out and never in its details;
//                'actions' among them takes the actions' cell too; with none of them left
//                (no row has anything in them) the note wraps in its own cell
//                phone: what the cell is when a phone draws the row as a card, the first
//                column its name: 'state' top right, 'line' joined with the others by ' · '
//                (the default), 'row' a line of its own, 'hide' left out
//                A row_class of dim fades the row: a row shown for its place, not for itself;
//                dt-bad or dt-warn gives a framed card's row a red or orange edge
//     rows       the things, one a row, already in their order (and by group, when grouped)
//     row_key    the field that names a row, or a function of the row
//     empty      the line shown in the table's place when there is no row (or slot empty)
//     more       (row, key) => whether that cell has more to say in the details
//     opens      (row) => whether the row has details of its own (slot details), in its bar
//     acts       (row) => whether the row has actions, for a table where some rows have none:
//                one whose actions folded away then has nothing to open
//     row_class  (row) => classes of the row, such as off
//     chosen     (row) => whether the row is the one picked, drawn highlighted
//     group      (row) => the group the row is in: a row of its own (slot group_head) begins
//                each, the rows of one group next to each other
//     head       false for a table with no row of column headers (the columns still measured)
//     depth      (row) => how deep the row is in a tree, its first cell indented as much
//     branch     (row) => open | closed | null: a branch's mark in its first cell, emitting
//                branch(row) on its click; the page opens and closes it
//     limit      how many rows are shown before a button shows the other ones
//     on_row     (row, event) => a click on the row is the page's too (a folder opened, a file
//                ticked); the row is still shown whole when it has more to show
//     marks      false for a table whose page shows a row whole its own way, picked by on_row:
//                a click on a row opens no window (a framed card's ⋯ still does)
//     actions_label, actions_fold   the actions column's header, and when it folds (0: first)
//     sort       {key, down}: the column sorted by, emitting sort(key) on a header's click
//     selected   the keys of the rows ticked, a box on each row, emitting selected(keys); a
//                drag from a row's empty part (not its links, buttons and boxes) draws a
//                rectangle that ticks the rows it crosses, the ones ticked before kept with
//                Ctrl, Shift or Cmd held, and scrolls the page at its top and bottom edges;
//                Esc puts the ticks back as they were
//     tickable   (row) => whether its box ticks: one that cannot is a dashed box (Updates: a
//                machine Install cannot take); tick_all false for no box in the header
//                that ticks them all
//     framed     the kit's table card: the tools on top (slot tools), a band of headers, a ⋯ at
//                the end of each row that has more, opening it in the window with its actions,
//                a footer of counts (foot), fifty rows and Show 50 more past them
//     total      how many there are before the filter: none at all draws the empty state,
//                empty_icon (the inside of a 24x24 svg), empty_title and empty, with slot
//                empty_act, in place of the tools and the table
//     foot       [{text, tone}] the footer's counts, tone '' or bad or warn
//     title      a framed card's own title, in a band over its tools, with its count
//
// Slots
//     cell        {row, column, more}: a cell, more true when drawn in the details; an icon
//                 goes first in it as an element with class dt-icon
//     details     {row}: more lines of the row's bar, as dt and dd
//     actions     {row, ask, close}: the row's actions, buttons; ask(question, yes, action) puts
//                 a question in their place, "Remove it?" with yes and Cancel, the same
//                 everywhere; close() puts the row's window away, for an action that opens one
//                 of its own (a form)
//     below       {row}: rows of the page's own under the row, full width, drawn when it renders
//                 anything (a log, a form, a message)
//     group_head  {group, rows}: the row that begins a group
//     empty       the line shown when there is no row
//     tools       the find box and the chips, inside a framed card's top
//     head_acts   what the band of a framed card's title holds at its end: Service here
//     empty_act   the primary action of a framed card's empty state
//
// Emits: sort(key), selected(keys), branch(row)
const data_table = {
    template: `
<div class="data-table-room" :class="{'card dt-card': framed}">
    <div v-if="(framed && (title !== ''))" class="card-head"><h2>{{ title }} <span v-if="((total !== null) || (rows.length > 0))" class="muted">{{ ((total === null) ? rows.length : total) }}</span></h2><slot name="head_acts"/></div>
    <div v-if="(framed && ($slots.tools !== undefined) && (empty_big === false))" class="dt-tools"><slot name="tools"/></div>
    <div v-if="empty_big" class="dt-empty-big">
        <span class="dt-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="empty_icon"/></span>
        <h3>{{ empty_title }}</h3>
        <p>{{ empty }}</p>
        <slot name="empty_act"/>
    </div>
    <p v-else-if="(rows.length === 0)" class="muted data-table-empty"><slot name="empty">{{ ((framed && (empty_title !== '')) ? 'Nothing matches.' : empty) }}</slot></p>
    <fold-table v-else v-slot="fold" :order="fold_order" @folded="v => (folded = v)">
        <table class="data-table" :class="{'dt-bare': (head === false), 'dt-framed': framed}">
            <thead>
                <tr>
                    <th v-if="(selected !== undefined)" class="dt-tick"><input v-if="tick_all" type="checkbox" aria-label="Tick every row" :checked="all_ticked" @change="tick_every($event.target.checked)"></th>
                    <th v-for="column of columns_shown" :key="column.key" :data-fold="fold_name(column)" :class="{wraps: (column.wraps === true), 'dt-right': (column.align === 'right')}">
                        <button v-if="(column.sort === true)" type="button" class="dt-sort" :class="{on: sorted_by(column)}" @click="$emit('sort', column.key)">{{ column.label }}<span v-if="sorted_by(column)">{{ (sort.down ? ' ↓' : ' ↑') }}</span></button>
                        <template v-else>{{ column.label }}</template>
                    </th>
                    <th v-if="(has_actions && (framed === false))" data-fold="actions" class="dt-actions">{{ actions_label }}</th>
                    <th v-if="row_menu" class="dt-menu-cell"></th>
                </tr>
            </thead>
            <tbody ref="body" @mousedown="band_down">
                <template v-for="(row, index) of rows_shown" :key="key_of(row)">
                    <tr v-if="group_begins(index)" class="dt-group">
                        <td :colspan="span_of(fold.folded)"><slot name="group_head" :group="group(row)" :rows="rows.filter(v => (group(v) === group(row)))">{{ group(row) }}</slot></td>
                    </tr>
                    <tr :class="row_classes(row, fold.folded)" :data-row="index" @click="row_click(row, fold.folded, $event)">
                        <td v-if="(selected !== undefined)" class="dt-tick"><input type="checkbox" :aria-label="(tickable_of(row) ? 'Tick this row' : 'Cannot be ticked')" :disabled="(tickable_of(row) === false)" :checked="(tickable_of(row) && selected.includes(key_of(row)))" @change="tick(row, $event.target.checked)"></td>
                        <template v-for="(column, i) of columns_shown" :key="column.key">
                        <td v-if="(spread_over(row).includes(column.key) === false)" :data-fold="fold_name(column)" :data-spread="spread_of(row, column)" :colspan="spread_span(row, column)" :class="[cell_classes(column, i), {'dt-note': note_of(row, column)}]" :style="((i === 0) ? indent_of(row) : null)">
                            <button v-if="((i === 0) && (branch !== null) && (branch(row) !== null))" type="button" class="dt-branch" :class="branch(row)" :aria-label="((branch(row) === 'open') ? 'Close the branch' : 'Open the branch')" @click="$emit('branch', row)"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg></button>
                            <span v-else-if="((i === 0) && (branch !== null))" class="dt-branch-none"></span>
                            <slot name="cell" :row="row" :column="column" :more="false">{{ row[column.key] }}</slot>
                            <!-- On a phone's card the row's state stands top right, over the name's
                                 line: an unseen copy of it here keeps the name clear of it, however
                                 wide its words -->
                            <span v-if="((i === 0) && (state_column !== null))" class="dt-ph-spacer" aria-hidden="true"><slot name="cell" :row="row" :column="state_column" :more="false">{{ row[state_column.key] }}</slot></span>
                        </td>
                        </template>
                        <td v-if="(has_actions && (framed === false) && (spread_over(row).includes('actions') === false))" data-fold="actions" class="dt-actions">
                            <span v-if="asking_of(row)" class="dt-confirm">{{ asking.question }} <button type="button" class="danger" @click="ask_yes">{{ asking.yes }}</button><button type="button" @click="asking = null">Cancel</button></span>
                            <slot v-else name="actions" :row="row" :ask="(question, yes, action) => ask(row, question, yes, action)" :close="() => (whole = null)"/>
                        </td>
                        <td v-if="row_menu" class="dt-menu-cell"><button v-if="opens_now(row, fold.folded)" type="button" class="dt-menu" title="More: every column and what it can do" :aria-expanded="String(whole === key_of(row))" @click="whole = ((whole === key_of(row)) ? null : key_of(row))"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button></td>
                    </tr>
                    <tr v-if="below_of(row)" class="dt-below">
                        <td :colspan="span_of(fold.folded)"><slot name="below" :row="row"/></td>
                    </tr>
                </template>
                <tr v-if="((framed === false) && (rows_shown.length < rows.length))" class="dt-more">
                    <td :colspan="span_of(fold.folded)"><button type="button" class="link" @click="all_shown = true">Show the other {{ rows.length - rows_shown.length }}</button></td>
                </tr>
            </tbody>
        </table>
    </fold-table>
    <div v-if="(band !== null)" class="dt-band" :style="band_style" aria-hidden="true"></div>
    <div v-if="(framed && (empty_big === false) && ((foot !== null) || (rows_shown.length < rows.length)))" class="dt-foot">
        <span v-if="(foot !== null)" class="dt-foot-says"><template v-for="(part, i) of foot" :key="i"><template v-if="(i > 0)"> · </template><span :class="part.tone">{{ part.text }}</span></template></span>
        <span v-if="(rows_shown.length < rows.length)" class="dt-foot-more">
            <button type="button" @click="shown_more += 50">Show {{ Math.min(50, rows.length - rows_shown.length) }} more</button>
            <button type="button" @click="all_shown = true">Show all {{ rows.length }}</button>
        </span>
    </div>
    <div v-if="whole_shown(folded)" class="dt-window" @click.self="whole = null">
    <div class="dt-whole" role="dialog" aria-modal="true" tabindex="-1">
        <div class="dt-whole-head">
            <b><slot name="cell" :row="whole_row" :column="columns[0]" :more="true">{{ whole_row[columns[0].key] }}</slot></b>
            <button type="button" class="link" title="Close (Esc)" @click="whole = null">Close</button>
        </div>
        <dl ref="whole_body" class="fold-details dt-whole-body" tabindex="-1">
            <template v-for="column of whole_columns(whole_row)" :key="('whole-' + column.key)">
                <dt>{{ column.label }}</dt>
                <dd><slot name="cell" :row="whole_row" :column="column" :more="true">{{ whole_row[column.key] }}</slot></dd>
            </template>
            <slot name="details" :row="whole_row"/>
        </dl>
        <dl v-if="(has_actions && (framed || folded.includes('actions')) && ((acts === null) || acts(whole_row)))" class="fold-details dt-whole-foot">
            <dt>{{ actions_label }}</dt>
            <dd class="fold-actions dt-actions">
                <span v-if="asking_of(whole_row)" class="dt-confirm">{{ asking.question }} <button type="button" class="danger" @click="ask_yes">{{ asking.yes }}</button><button type="button" @click="asking = null">Cancel</button></span>
                <slot v-else name="actions" :row="whole_row" :ask="(question, yes, action) => ask(whole_row, question, yes, action)" :close="() => (whole = null)"/>
            </dd>
        </dl>
    </div>
    </div>
</div>
`,
    components: {'fold-table': fold_table},
    props: {
        columns: {type: Array, required: true},
        rows: {type: Array, required: true},
        row_key: {type: [String, Function], default: 'key'},
        empty: {type: String, default: 'Nothing here yet.'},
        more: {type: Function, default: null},
        opens: {type: Function, default: null},
        acts: {type: Function, default: null},
        row_class: {type: Function, default: null},
        chosen: {type: Function, default: null},
        group: {type: Function, default: null},
        head: {type: Boolean, default: true},
        depth: {type: Function, default: null},
        branch: {type: Function, default: null},
        limit: {type: Number, default: null},
        on_row: {type: Function, default: null},
        marks: {type: Boolean, default: true},
        actions_label: {type: String, default: ''},
        actions_fold: {type: Number, default: 0},
        sort: {type: Object, default: null},
        selected: {type: Array, default: undefined},
        tickable: {type: Function, default: null},
        tick_all: {type: Boolean, default: true},
        framed: {type: Boolean, default: false},
        total: {type: Number, default: null},
        empty_title: {type: String, default: ''},
        empty_icon: {type: String, default: ''},
        foot: {type: Array, default: null},
        title: {type: String, default: ''},
    },
    emits: ['sort', 'selected', 'branch'],
    data: function () {
        // The key of the row shown whole in the bar, or null; whether every row is shown past the
        // limit; and the question standing in a row's actions, {key, question, yes, action}
        // folded: the columns folded now, as fold_table last said, for the bar outside it
        // shown_more: the rows shown past a framed card's first fifty, fifty a click
        // band: the rectangle being drawn over the rows, {left, top, width, height} in px from the
        // table's room, or null
        return {whole: null, folded: [], all_shown: false, shown_more: 0, asking: null, band: null};
    },
    watch: {
        // A window opened takes the keys in its body, which scrolls; Esc puts it away wherever
        // the focus went since
        whole: function (key) {
            if (key !== null) {
                this.$nextTick(function () {
                    if (this.$refs.whole_body !== undefined) {
                        this.$refs.whole_body.focus({preventScroll: true});
                    }
                });
            }
        },
    },
    mounted: function () {
        const self = this;
        // The drag that draws the rectangle, while the button is down: where it began and is
        // now, whether it moved enough to be one, and the ticks before it
        this.banding = null;
        this.escape_listener = function (event) {
            if ((event.key === 'Escape') && (self.whole !== null)) {
                self.whole = null;
            }
        };
        document.addEventListener('keydown', this.escape_listener);
    },
    unmounted: function () {
        document.removeEventListener('keydown', this.escape_listener);
        this.band_end(false);
    },
    computed: {
        has_actions: function () {
            return (this.$slots.actions !== undefined);
        },
        // A framed card shows fifty rows unless told another limit
        limit_now: function () {
            return ((this.framed === true) && (this.limit === null)) ? 50 : this.limit;
        },
        rows_shown: function () {
            return ((this.limit_now === null) || this.all_shown) ? this.rows : this.rows.slice(0, this.limit_now + this.shown_more);
        },
        // Nothing at all, not nothing that matches: the card says what would be here and how
        // to make the first one
        empty_big: function () {
            if ((this.framed === false) || (this.empty_title === '')) {
                return false;
            }
            return (this.total === null) ? (this.rows.length === 0) : (this.total === 0);
        },
        // Whether a framed card's rows end in a ⋯ that opens them: they have actions, or more
        row_menu: function () {
            return this.framed && (this.has_actions || (this.opens !== null) || (this.$slots.details !== undefined));
        },
        // The columns with something to say in a row: one empty in every row, or taken over by a
        // spread cell in every row, is left out, its header too, rather than stand as a bare header
        // The column a phone's card draws top right, as the row's state; null for none
        state_column: function () {
            return this.framed ? (this.columns_shown.find(v => v.phone === 'state') || null) : null;
        },
        columns_shown: function () {
            return this.columns.filter(v => this.rows.some(vv => said(v, vv) && (this.spread_over(vv).includes(v.key) === false)));
        },
        // The columns that may fold, the least needed first; the actions before them all
        fold_order: function () {
            const folding = this.columns_shown.filter(v => Number.isFinite(v.fold)).slice().sort((a, b) => (a.fold - b.fold));
            const out = folding.map(v => v.key);
            if (this.has_actions && (this.framed === false)) {
                const at = folding.findIndex(v => v.fold > this.actions_fold);
                out.splice((at === -1) ? out.length : at, 0, 'actions');
            }
            return out;
        },
        // The row shown whole, while it is still among the rows
        whole_row: function () {
            return (this.whole === null) ? null : (this.rows.find(v => this.key_of(v) === this.whole) || null);
        },
        band_style: function () {
            return {left: `${this.band.left}px`, top: `${this.band.top}px`, width: `${this.band.width}px`, height: `${this.band.height}px`};
        },
        all_ticked: function () {
            const rows = this.rows.filter(v => this.tickable_of(v));
            return (rows.length > 0) && rows.every(v => this.selected.includes(this.key_of(v)));
        },
    },
    methods: {
        key_of: function (row) {
            return (typeof this.row_key === 'function') ? this.row_key(row) : row[this.row_key];
        },
        fold_name: function (column) {
            return Number.isFinite(column.fold) ? column.key : undefined;
        },
        sorted_by: function (column) {
            return (this.sort !== null) && (this.sort.key === column.key);
        },
        group_begins: function (index) {
            if (this.group === null) {
                return false;
            }
            return (index === 0) || (this.group(this.rows_shown[index - 1]) !== this.group(this.rows_shown[index]));
        },
        // A tree's first cell indented by its depth, from the room a first cell has here: a
        // card's (--dt-first) or the page's
        indent_of: function (row) {
            return (this.depth === null) ? null : {paddingLeft: `calc(${this.depth(row)*1.1}rem + var(--dt-first, .6rem))`};
        },
        // Whether the page has rows of its own under this one: its slot renders something
        below_of: function (row) {
            if (this.$slots.below === undefined) {
                return false;
            }
            return nodes_drawn(this.$slots.below({row}));
        },
        // What makes a row worth a bar: every column folded away, and every one with more to say;
        // never a column a spread cell took over in this row
        details_of: function (row, folded) {
            const taken = this.spread_over(row);
            return this.columns.filter(v => (taken.includes(v.key) === false) && ((folded.includes(v.key) && said(v, row)) || ((this.more !== null) && this.more(row, v.key))));
        },
        // The keys of the columns a spread cell takes over in this row
        spread_over: function (row) {
            return this.columns.flatMap(v => ((v.spread === undefined) ? [] : (v.spread(row) || [])));
        },
        // The columns a cell spreads over in this row, of the ones the table has
        spread_keys: function (row, column) {
            const keys = (column.spread === undefined) ? [] : (column.spread(row) || []);
            return keys.filter(v => ((v === 'actions') || this.columns_shown.some(vv => (vv.key === v))));
        },
        // A spread cell's colspan with every column shown, fold_table narrowing it to the shown
        // ones; bound here, so a cell that stops spreading loses it with its data-spread
        spread_span: function (row, column) {
            const keys = this.spread_keys(row, column);
            return (keys.length === 0) ? undefined : 1 + keys.length;
        },
        // What a cell spreads over, for fold_table to set its colspan; undefined for most cells
        spread_of: function (row, column) {
            const keys = this.spread_keys(row, column);
            return (keys.length === 0) ? undefined : keys.join(' ');
        },
        // A cell that would spread over columns no row has anything in: its note wraps in its
        // own cell instead
        note_of: function (row, column) {
            const keys = (column.spread === undefined) ? [] : (column.spread(row) || []);
            return (keys.length > 0) && (this.spread_keys(row, column).length === 0);
        },
        opens_now: function (row, folded) {
            if ((this.details_of(row, folded).length > 0) || ((this.opens !== null) && this.opens(row))) {
                return true;
            }
            return this.has_actions && (this.framed || folded.includes('actions')) && ((this.acts === null) || this.acts(row));
        },
        // Whether the bar is drawn: a row is shown whole, and it still has more to show at this
        // width; a framed card's ⋯ opens it even where a click on the row is the page's
        whole_shown: function (folded) {
            return (this.marks || this.framed) && (this.whole_row !== null) && this.opens_now(this.whole_row, folded);
        },
        // The row whole: every column after its name that has anything to say for it
        whole_columns: function (row) {
            const taken = this.spread_over(row);
            return this.columns.slice(1).filter(v => (taken.includes(v.key) === false) && said(v, row));
        },
        // A click on the row is the page's when it takes them, and shows the row whole when it
        // has more to show, or puts the bar away when it is the row shown; a click on a link, a
        // button or a box inside it is theirs
        row_click: function (row, folded, event) {
            if (event.target.closest('a, button, input, select, label, textarea') !== null) {
                return;
            }
            if (this.on_row !== null) {
                this.on_row(row, event);
            }
            if (this.marks && this.opens_now(row, folded)) {
                const key = this.key_of(row);
                this.whole = (this.whole === key) ? null : key;
            }
        },
        row_classes: function (row, folded) {
            const whole = (this.whole !== null) && (this.whole === this.key_of(row));
            const out = {foldable: (this.on_row !== null) || (this.marks && this.opens_now(row, folded)), open: whole, chosen: whole || ((this.chosen !== null) && this.chosen(row))};
            if (this.row_class !== null) {
                for (const name of [].concat(this.row_class(row) || [])) {
                    out[name] = true;
                }
            }
            return out;
        },
        // A framed card's cell also says what it is on a phone's card: the first is the name
        cell_classes: function (column, i) {
            const out = {wraps: (column.wraps === true), 'dt-clip': (column.clip === true), 'dt-right': (column.align === 'right')};
            if (this.framed) {
                out[(i === 0) ? 'dt-ph-name' : `dt-ph-${column.phone || 'line'}`] = true;
            }
            return out;
        },
        // The columns shown now, for a full-width cell to span them all
        span_of: function (folded) {
            const shown = this.columns_shown.filter(v => (folded.includes(v.key) === false)).length;
            const actions = (this.has_actions && (this.framed === false) && (folded.includes('actions') === false)) ? 1 : 0;
            return (shown + ((this.selected !== undefined) ? 1 : 0) + actions + (this.row_menu ? 1 : 0));
        },
        tick: function (row, on) {
            const key = this.key_of(row);
            const rest = this.selected.filter(v => v !== key);
            this.$emit('selected', on ? rest.concat([key]) : rest);
        },
        tick_every: function (on) {
            this.$emit('selected', on ? this.rows.filter(v => this.tickable_of(v)).map(v => this.key_of(v)) : []);
        },
        tickable_of: function (row) {
            return (this.tickable === null) || this.tickable(row);
        },
        // A press on a row's empty part, the left button: a drag from here draws the rectangle.
        // The press selects no text, as a click on a row never did anything with it
        band_down: function (event) {
            if ((this.selected === undefined) || (event.button !== 0)) {
                return;
            }
            if (event.target.closest('a, button, input, select, label, textarea, .dt-below') !== null) {
                return;
            }
            event.preventDefault();
            this.band_end(false);
            const body = this.$refs.body.getBoundingClientRect();
            const kept = (event.ctrlKey || event.shiftKey || event.metaKey) ? this.selected.slice() : [];
            this.banding = {from_x: event.clientX - body.left, from_y: event.clientY - body.top, x: event.clientX, y: event.clientY, on: false, before: this.selected.slice(), kept, frame: null, scroller: scroller_of(this.$el)};
            this.band_listeners = {move: this.band_move, up: this.band_up, key: this.band_key, scroll: this.band_draw};
            window.addEventListener('mousemove', this.band_listeners.move);
            window.addEventListener('mouseup', this.band_listeners.up);
            window.addEventListener('keydown', this.band_listeners.key);
            window.addEventListener('scroll', this.band_listeners.scroll, true);
        },
        // Moved 4 px or more, the press is a drag and the rectangle shows; it follows the pointer,
        // and the page scrolls while the pointer is near its top or bottom edge
        band_move: function (event) {
            const banding = this.banding;
            banding.x = event.clientX;
            banding.y = event.clientY;
            if (banding.on === false) {
                const body = this.$refs.body.getBoundingClientRect();
                if (Math.hypot(event.clientX - body.left - banding.from_x, event.clientY - body.top - banding.from_y) < 4) {
                    return;
                }
                banding.on = true;
                window.getSelection().removeAllRanges();
                banding.frame = requestAnimationFrame(this.band_scroll);
            }
            this.band_draw();
        },
        // The rectangle from where the press was in the rows, wherever they have scrolled since,
        // to the pointer, kept inside the rows; every row it crosses is ticked
        band_draw: function () {
            const banding = this.banding;
            if ((banding === null) || (banding.on === false) || (this.$refs.body === undefined)) {
                return;
            }
            const body = this.$refs.body.getBoundingClientRect();
            const room = this.$el.getBoundingClientRect();
            const x = Math.min(Math.max(banding.x - body.left, 0), body.width);
            const y = Math.min(Math.max(banding.y - body.top, 0), body.height);
            const left = Math.min(x, banding.from_x);
            const top = Math.min(y, banding.from_y);
            const bottom = Math.max(y, banding.from_y);
            this.band = {left: body.left - room.left + left, top: body.top - room.top + top, width: Math.abs(x - banding.from_x), height: bottom - top};
            const crossed = [];
            for (const tr of this.$refs.body.querySelectorAll(':scope > tr[data-row]')) {
                const rect = tr.getBoundingClientRect();
                const row = this.rows_shown[Number(tr.dataset.row)];
                if ((rect.bottom - body.top > top) && (rect.top - body.top < bottom) && this.tickable_of(row)) {
                    crossed.push(this.key_of(row));
                }
            }
            const keys = banding.kept.concat(crossed.filter(v => (banding.kept.includes(v) === false)));
            if ((keys.length !== this.selected.length) || keys.some(v => (this.selected.includes(v) === false))) {
                this.$emit('selected', keys);
            }
        },
        // Each frame while the pointer is within 40 px of the top or bottom of what scrolls the
        // page, or past it, the page scrolls that way, faster the nearer the edge
        band_scroll: function () {
            const banding = this.banding;
            if ((banding === null) || (banding.on === false)) {
                return;
            }
            const scroller = banding.scroller;
            const top = (scroller === null) ? 0 : scroller.getBoundingClientRect().top;
            const bottom = (scroller === null) ? window.innerHeight : scroller.getBoundingClientRect().bottom;
            let step = 0;
            if (banding.y < top + 40) {
                step = -Math.min(40, Math.ceil((top + 40 - banding.y)/2));
            }
            else if (banding.y > bottom - 40) {
                step = Math.min(40, Math.ceil((banding.y - bottom + 40)/2));
            }
            if (step !== 0) {
                if (scroller === null) {
                    window.scrollBy(0, step);
                }
                else {
                    scroller.scrollTop += step;
                }
            }
            banding.frame = requestAnimationFrame(this.band_scroll);
        },
        // Let go: a drag keeps what it ticked, and the click it ends in opens nothing
        band_up: function () {
            const dragged = (this.banding !== null) && this.banding.on;
            this.band_end(false);
            if (dragged) {
                window.addEventListener('click', click_eat, {capture: true, once: true});
                setTimeout(() => window.removeEventListener('click', click_eat, {capture: true}), 0);
            }
        },
        // Esc while drawing puts the ticks back as they were before the press
        band_key: function (event) {
            if (event.key === 'Escape') {
                event.stopPropagation();
                this.band_end(true);
            }
        },
        band_end: function (undo) {
            const banding = this.banding;
            if (banding === null) {
                return;
            }
            this.banding = null;
            this.band = null;
            if (banding.frame !== null) {
                cancelAnimationFrame(banding.frame);
            }
            window.removeEventListener('mousemove', this.band_listeners.move);
            window.removeEventListener('mouseup', this.band_listeners.up);
            window.removeEventListener('keydown', this.band_listeners.key);
            window.removeEventListener('scroll', this.band_listeners.scroll, true);
            if (undo) {
                this.$emit('selected', banding.before);
            }
        },
        // A question in a row's actions: yes does it, Cancel puts the actions back
        ask: function (row, question, yes, action) {
            this.asking = {key: this.key_of(row), question, yes, action};
        },
        asking_of: function (row) {
            return (this.asking !== null) && (this.asking.key === this.key_of(row));
        },
        ask_yes: function () {
            const action = this.asking.action;
            this.asking = null;
            action();
        },
    },
};

// The click a drag over the rows ends in, eaten before it reaches a row: a folder stays shut
function click_eat(event)
{
    event.stopPropagation();
    event.preventDefault();
}

// Whether a column's cell has anything to say for this row
function said(column, row)
{
    return (column.hide === undefined) || (column.hide(row) === false);
}

// Whether these nodes draw anything. A slot handed on by a component between is a fragment, there
// even when the slot draws nothing
function nodes_drawn(nodes)
{
    return nodes.some(v => (v.type !== Comment) && ((v.type !== Fragment) || nodes_drawn(v.children)));
}

export default data_table;
