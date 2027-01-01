import fold_table from './fold_table.js';
import menu_pop from './menu_pop.js';
import page_under from './page_under.js';
import scroller_of from './scroller_of.js';
import under_page from './under_page.js';
import unread_note from './unread_note.js';

import {Comment, Fragment} from 'vue';

// A table of more rows than this has only those near the view on the page (rows_widest)
const LONG_FROM = 200;

// A framed card's Show all draws every row at once: of a list longer than this it would hold the
// page still, so that one shows fifty more a click instead
const ALL_AT_ONCE = 500;

// How far over and under the view its rows are drawn, in px: a turn of the wheel meets them there
const SPARE_PX = 1000;

// They come and go this many at a time
const BLOCK = 20;

// How tall a row is taken to be until one is measured
const ROW_PX = 44;

// The one table of every page: the same look and the same behaviour wherever a list of things
// is shown. Columns that do not fit fold away, the least needed first (fold_table). A click on a
// row, anywhere but its links, buttons and boxes, goes a level in, to the thing's own page at
// its own address (page_under): its name and its actions at its head, every column under them,
// and what the page adds. The crumbs and the browser's Back lead out to the list as it was left.
// No mark down the left edge, no details opening under a row, no window over the page. Actions
// sit last, one style for all; where they do not fit, a ⋯ at the row's end is the menu of them.
//
// Props
//     columns    [{key, label, room, fold, wraps, clip, align, sort, wide, hide, spread}]: room how
//                many characters wide the column is, whatever its cells say: a value that grows,
//                or a row that comes or goes, moves no column. The name, which has none, takes
//                what the others leave; a cell wider than its room widens it; fold a number, the
//                lowest folds first, or absent for a column that never folds; wraps for a name
//                that may wrap; clip for one line cut with … (whole on the thing's page);
//                align 'right' for figures; sort for a header that sorts on a click;
//                wide false for one that wraps and yet takes no row of its own among the facts
//                of the thing's page;
//                hide(row) for a cell with nothing to say, left out of the thing's page too;
//                a column with nothing to say in any row is left out, header
//                and all; spread(row) for the keys of the columns after it that the cell
//                takes over in that row, the ones of them shown (fold_table): a note written
//                across a row's empty cells, those cells left out and never on its page;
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
//     under      where its things' pages are in the address, after the page's own: [] for a page
//                of one list (/tokens/<key>), ['remotes'] for one of several; null for a table
//                whose rows open no page of their own
//     name_of    (row) => what the crumbs call the thing; its first column's words when not said
//     opens      (row) => whether the row opens a page, for a table where some do not
//     opens_text what a row's menu calls its page, where Open would say another thing
//     rows_all   every row there is, for a table shown filtered: the one open stays open when a
//                chip leaves it out of the rows
//     known      false until the list is read: what the address names is waited for till then.
//                With no row yet, the table says that it is being read, never that there is
//                nothing
//     trouble    why the list could not be read, or '': said in its place with Retry, over
//                the rows where there are some from before, and in place of what the address names
//     page_facts false for a page that says all of it in a form of its own (slot page): the
//                columns are not said over it
//     acts       (row) => whether the row has actions, for a table where some rows have none
//     row_class  (row) => classes of the row, such as off
//     chosen     (row) => whether the row is the one picked, drawn highlighted
//     group      (row) => the group the row is in: a row of its own (slot group_head) begins
//                each, the rows of one group next to each other
//     head       false for a table with no row of column headers (the columns still measured)
//     depth      (row) => how deep the row is in a tree, its first cell indented as much
//     branch     (row) => open | closed | null: a branch's mark in its first cell, emitting
//                branch(row) on its click; the page opens and closes it
//     limit      how many rows are shown before Show all shows the other ones
//     rows_widest   for a list that may be thousands of rows long: a row or two as wide in every
//                column as any of them. The table then has only the rows near the view on the
//                page, a gap as tall as they are in place of the others, and these, never seen,
//                keep its columns as they are whichever rows are drawn. For a table with no groups
//                and nothing under its rows; another list is another table (a :key)
//     on_row     (row, event) => a click on the row is the page's (a folder opened, a file
//                ticked, a remote's page), for a table with no `under`
//     actions_label, actions_fold   the actions column's header, and when it folds (0: first)
//     sort       {key, down}: the column sorted by, emitting sort(key) on a header's click
//     selected   the keys of the rows ticked, a box on each row, emitting selected(keys); a
//                drag from a row's empty part (not its links, buttons and boxes) draws a
//                rectangle that ticks the rows it crosses, the ones ticked before kept with
//                Ctrl, Shift or Cmd held, and scrolls the page at its top and bottom edges;
//                Esc puts the ticks back as they were
//     tickable   (row) => whether its box ticks: one that cannot is a dashed box (Updates: a
//                remote Install cannot take); tick_all false for no box in the header
//                that ticks them all
//     framed     the kit's table card: the tools on top (slot tools), a band of headers, a ⋯ at
//                the end of each row, a menu of what the row can do (menu_pop), a footer of
//                counts (foot), fifty rows and Show all past them (Show 50 more in a list
//                too long to draw at once)
//     total      how many there are before the filter: none at all draws the empty state,
//                empty_icon (the inside of a 24x24 svg), empty_title and empty, with slot
//                empty_act, in place of the tools and the table
//     foot       [{text, tone}] the footer's counts, tone '' or bad or warn
//     title      a framed card's own title, in a band over its tools, with its count
//     note       what the page says of the last thing done, note_bad when it went wrong: said on
//                the thing's page too, which covers the page's own line
//
// Slots
//     cell        {row, column, more}: a cell, more true when drawn on the thing's page; an icon
//                 goes first in it as an element with class dt-icon
//     details     {row}: more facts of the thing's page, a dt and a dd in a div each
//     actions     {row, ask}: the row's actions, buttons; ask(question, yes, action) puts a
//                 question in their place, "Remove it?" with yes and Cancel, the same everywhere
//     page        {row}: the rest of the thing's page, under its head: cards, a form
//     below       {row}: rows of the page's own under the row, full width, drawn when it renders
//                 anything (a log, a form, a message); under its head on the thing's page
//     group_head  {group, rows}: the row that begins a group
//     empty       the line shown when there is no row
//     tools       the find box and the chips, inside a framed card's top
//     head_acts   what the band of a framed card's title holds at its end: Service here
//     empty_act   the primary action of a framed card's empty state
//     foot_acts   what the footer holds at its end, for a list read a page at a time: Show older
//     rows        {rows}: the rows shown, drawn by the page its own way in the table's place, as cards
//
// Emits: sort(key), selected(keys), branch(row), again (Retry, after a trouble)
const data_table = {
    template: `
<div class="data-table-room" :class="{'card dt-card': framed}">
    <div v-if="(framed && (title !== ''))" class="card-head"><h2>{{ title }} <span v-if="(is_read && ((total !== null) || (rows.length > 0)))" class="muted">{{ ((total === null) ? rows.length : total).toLocaleString('en-US') }}</span></h2><slot name="head_acts"/></div>
    <div v-if="(framed && ($slots.tools !== undefined) && is_read && (empty_big === false))" class="dt-tools"><slot name="tools"/></div>
    <unread-note v-if="((trouble !== '') || (is_read === false))" :trouble="trouble" :under="under" @again="$emit('again')"/>
    <div v-if="empty_big" class="dt-empty-big">
        <span class="dt-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="empty_icon"/></span>
        <h3>{{ empty_title }}</h3>
        <p v-if="(empty !== '')">{{ empty }}</p>
        <slot name="empty_act"/>
    </div>
    <p v-else-if="(is_read && (rows.length === 0))" class="muted data-table-empty"><slot name="empty">{{ ((framed && (empty_title !== '')) ? 'No matches' : (empty || 'None')) }}</slot></p>
    <slot v-else-if="is_read" name="rows" :rows="rows_shown">
    <fold-table v-slot="fold" :order="fold_order">
        <table class="data-table" :class="{'dt-bare': (head === false), 'dt-framed': framed}" :aria-rowcount="(is_long ? (rows_shown.length + 1) : undefined)">
            <colgroup>
                <col v-if="(selected !== undefined)">
                <col v-for="column of columns_shown" :key="column.key" :data-fold="fold_name(column)" :style="room_of(column)">
                <col v-if="(has_actions && (framed === false))" data-fold="actions">
                <col v-if="menu_shown(fold.folded)">
            </colgroup>
            <thead>
                <tr>
                    <th v-if="(selected !== undefined)" class="dt-tick"><input v-if="tick_all" type="checkbox" aria-label="Tick every row" :checked="all_ticked" @change="tick_every($event.target.checked)"></th>
                    <th v-for="column of columns_shown" :key="column.key" :data-fold="fold_name(column)" :class="{wraps: (column.wraps === true), 'dt-right': (column.align === 'right')}">
                        <button v-if="(column.sort === true)" type="button" class="dt-sort" :class="{on: sorted_by(column)}" @click="$emit('sort', column.key)">{{ column.label }}<span v-if="sorted_by(column)">{{ (sort.down ? ' ↓' : ' ↑') }}</span></button>
                        <template v-else>{{ column.label }}</template>
                    </th>
                    <th v-if="(has_actions && (framed === false))" data-fold="actions" class="dt-actions">{{ actions_label }}</th>
                    <th v-if="menu_shown(fold.folded)" class="dt-menu-cell"></th>
                </tr>
            </thead>
            <tbody ref="body" @mousedown="band_down">
                <tr v-if="(drawn.above > 0)" class="dt-gap" aria-hidden="true"><td :colspan="span_of(fold.folded)" :style="gap_style(drawn.above)"></td></tr>
                <template v-for="(row, index) of rows_drawn" :key="key_of(row)">
                    <tr v-if="group_begins(drawn.from + index)" class="dt-group">
                        <td :colspan="span_of(fold.folded)"><slot name="group_head" :group="group(row)" :rows="rows.filter(v => (group(v) === group(row)))">{{ group(row) }}</slot></td>
                    </tr>
                    <tr :class="row_classes(row)" :data-row="(drawn.from + index)" :aria-rowindex="(is_long ? (drawn.from + index + 2) : undefined)" @click="row_click(row, $event)">
                        <td v-if="(selected !== undefined)" class="dt-tick"><input type="checkbox" :aria-label="(tickable_of(row) ? 'Tick this row' : 'Cannot be ticked')" :disabled="(tickable_of(row) === false)" :checked="(tickable_of(row) && ticked.has(key_of(row)))" @change="tick(row, $event.target.checked)"></td>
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
                            <slot v-else name="actions" :row="row" :ask="(question, yes, action) => ask(row, question, yes, action)"/>
                        </td>
                        <td v-if="menu_shown(fold.folded)" class="dt-menu-cell">
                            <menu-pop v-if="menu_of(row)" :label="('Actions: ' + name_said(row))" :asking="asking_of(row)" @closed="asking = null">
                                <span v-if="asking_of(row)" class="dt-confirm">{{ asking.question }}<span class="dt-confirm-acts"><button type="button" class="danger" @click="ask_yes">{{ asking.yes }}</button><button type="button" @click="asking = null">Cancel</button></span></span>
                                <template v-else>
                                    <button v-if="opens_of(row)" type="button" @click="row_open(row, $event)">{{ opens_text }}</button>
                                    <slot name="actions" :row="row" :ask="(question, yes, action) => ask(row, question, yes, action)"/>
                                </template>
                            </menu-pop>
                        </td>
                    </tr>
                    <tr v-if="below_of(row)" class="dt-below">
                        <td :colspan="span_of(fold.folded)"><slot name="below" :row="row"/></td>
                    </tr>
                </template>
                <tr v-if="(drawn.below > 0)" class="dt-gap" aria-hidden="true"><td :colspan="span_of(fold.folded)" :style="gap_style(drawn.below)"></td></tr>
                <template v-if="is_long">
                <tr v-for="(row, index) of rows_widest" :key="('widest ' + index)" class="dt-widest" aria-hidden="true">
                    <td v-if="(selected !== undefined)" class="dt-tick"></td>
                    <td v-for="(column, i) of columns_shown" :key="column.key" :data-fold="fold_name(column)" :class="cell_classes(column, i)"><slot name="cell" :row="row" :column="column" :more="false">{{ row[column.key] }}</slot></td>
                </tr>
                </template>
                <tr v-if="((framed === false) && (rows_shown.length < rows.length))" class="dt-more">
                    <td :colspan="span_of(fold.folded)"><button type="button" class="link" @click="all_shown = true">Show all {{ rows.length }}</button></td>
                </tr>
            </tbody>
        </table>
    </fold-table>
    </slot>
    <div v-if="(band !== null)" class="dt-band" :style="band_style" aria-hidden="true"></div>
    <div v-if="(framed && is_read && (empty_big === false) && ((foot !== null) || (rows_shown.length < rows.length)))" class="dt-foot">
        <span v-if="(foot !== null)" class="dt-foot-says"><template v-for="(part, i) of foot" :key="i"><template v-if="(i > 0)"> · </template><span :class="part.tone">{{ part.text }}</span></template></span>
        <span v-if="(rows_shown.length < rows.length)" class="dt-foot-more">
            <button v-if="(rows.length > ALL_AT_ONCE)" type="button" @click="shown_more += 50">Show 50 more</button>
            <button v-else type="button" @click="all_shown = true">Show all {{ rows.length }}</button>
        </span>
        <span v-if="($slots.foot_acts !== undefined)" class="dt-foot-more"><slot name="foot_acts"/></span>
    </div>
    <under-page v-if="(row_now !== null)" :key="key_now" :at="at_of(row_now)" :name="name_said(row_now)">
        <div class="item-card dt-page">
            <div class="item-top">
                <h1 class="item-what dt-page-name"><slot name="cell" :row="row_now" :column="columns[0]" :more="true">{{ row_now[columns[0].key] }}</slot></h1>
                <slot v-if="(state_of(row_now) !== null)" name="cell" :row="row_now" :column="state_of(row_now)" :more="true">{{ row_now[state_of(row_now).key] }}</slot>
                <span v-if="(has_actions && acts_of(row_now))" class="item-acts">
                    <span v-if="asking_of(row_now)" class="dt-confirm">{{ asking.question }} <button type="button" class="danger" @click="ask_yes">{{ asking.yes }}</button><button type="button" @click="asking = null">Cancel</button></span>
                    <slot v-else name="actions" :row="row_now" :ask="(question, yes, action) => ask(row_now, question, yes, action)"/>
                </span>
            </div>
            <dl v-if="page_facts" class="facts dt-page-facts">
                <div v-for="column of columns_page" :key="column.key" :class="{wide: ((column.wide !== false) && ((column.wraps === true) || (column.clip === true)))}">
                    <dt>{{ column.label }}</dt>
                    <dd><slot name="cell" :row="row_now" :column="column" :more="true">{{ row_now[column.key] }}</slot></dd>
                </div>
                <slot name="details" :row="row_now"/>
            </dl>
        </div>
        <p v-if="(note !== '')" :class="(note_bad ? 'bad' : 'muted')">{{ note }}</p>
        <slot name="page" :row="row_now"/>
        <slot name="below" :row="row_now"/>
    </under-page>
</div>
`,
    components: {'fold-table': fold_table, 'menu-pop': menu_pop, 'under-page': under_page, 'unread-note': unread_note},
    props: {
        columns: {type: Array, required: true},
        rows: {type: Array, required: true},
        row_key: {type: [String, Function], default: 'key'},
        empty: {type: String, default: ''},
        under: {type: Array, default: null},
        name_of: {type: Function, default: null},
        opens: {type: Function, default: null},
        opens_text: {type: String, default: 'Open'},
        rows_all: {type: Array, default: null},
        known: {type: Boolean, default: true},
        trouble: {type: String, default: ''},
        page_facts: {type: Boolean, default: true},
        acts: {type: Function, default: null},
        row_class: {type: Function, default: null},
        chosen: {type: Function, default: null},
        group: {type: Function, default: null},
        head: {type: Boolean, default: true},
        depth: {type: Function, default: null},
        branch: {type: Function, default: null},
        limit: {type: Number, default: null},
        rows_widest: {type: Array, default: null},
        on_row: {type: Function, default: null},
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
        note: {type: String, default: ''},
        note_bad: {type: Boolean, default: false},
    },
    emits: ['sort', 'selected', 'branch', 'again'],
    data: function () {
        // all_shown: every row is shown past the limit
        // shown_more: the rows a long framed card shows past its first fifty, fifty a click
        // asking: the question standing in a row's actions, {key, question, yes, action}
        // answered: the key of the row whose question was answered yes on its page
        // band: the rectangle being drawn over the rows, {left, top, width, height} in px from the
        // table's room, or null
        // view: what is seen of a long table, {top, bottom} in px from the top of its first row,
        // as it was when the rows on the page now were picked
        // row_px: how tall one of its rows is that was not on the page yet
        return {ALL_AT_ONCE, all_shown: false, shown_more: 0, asking: null, answered: null, band: null, view: {top: 0, bottom: SPARE_PX}, row_px: ROW_PX};
    },
    watch: {
        // What the address names is not on the list: removed on its own page a moment ago, the
        // list takes its place; else page_under says where it went, or that it is not there
        missing: {
            immediate: true,
            handler: function (key, before) {
                if ((key !== null) && (key === this.answered)) {
                    page_under.leave();
                }
                else if (key !== null) {
                    page_under.miss(this.under.concat([key]));
                }
                else if (typeof before === 'string') {
                    page_under.lost = false;
                }
            },
        },
        // Another page than the one a question was asked on
        key_now: function () {
            this.asking = null;
            this.answered = null;
        },
        // The list was read again: a row that came or went moves the ones after it to other blocks
        rows_shown: function () {
            if (this.is_long) {
                this.held = this.row_held();
                this.px_by_block.clear();
            }
        },
        // After the columns are measured (fold_table): until then the names in new rows wrap as if
        // no column was folded away
        drawn: function () {
            if (this.is_long) {
                this.$nextTick(this.view_settle);
            }
        },
    },
    beforeCreate: function () {
        // How tall each block of a long table was when it was last on the page, by its number
        this.px_by_block = new Map();

        // What stays where it is on the screen while other rows are drawn: {tr, top}, a row and
        // where it is; {tr: null} for the end of the page; null for nothing
        this.held = null;
    },
    mounted: function () {
        // The drag that draws the rectangle, while the button is down: where it began and is
        // now, whether it moved enough to be one, and the ticks before it
        this.banding = null;
        if (this.rows_widest === null) {
            return;
        }
        window.addEventListener('scroll', this.look_scrolled, {capture: true, passive: true});
        window.addEventListener('resize', this.look_soon);
        this.look_observer = new ResizeObserver(this.look_soon);
        this.look_observer.observe(this.$el);
        this.rows_look();
    },
    unmounted: function () {
        this.band_end(false);
        if (this.look_observer !== undefined) {
            window.removeEventListener('scroll', this.look_scrolled, {capture: true});
            window.removeEventListener('resize', this.look_soon);
            this.look_observer.disconnect();
            cancelAnimationFrame(this.look_frame);
        }
    },
    updated: function () {
        this.rows_look();
    },
    activated: function () {
        this.rows_look();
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
        // Too many rows to have on the page at once: ten thousand of them held it still for seconds
        // at every click
        is_long: function () {
            return Array.isArray(this.rows_widest) && (this.rows_shown.length > LONG_FROM);
        },
        // The rows on the page, from `from` up to `to`, and how tall those over and under them are
        drawn: function () {
            const count = this.rows_shown.length;
            return this.is_long ? rows_drawn_from_view(this.view, this.block_tops(), count) : {from: 0, to: count, above: 0, below: 0};
        },
        rows_drawn: function () {
            return this.is_long ? this.rows_shown.slice(this.drawn.from, this.drawn.to) : this.rows_shown;
        },
        // The keys ticked, to be asked about once a row
        ticked: function () {
            return new Set(this.selected);
        },
        // Whether there is a list to show: it was read, or some of it is here already
        is_read: function () {
            return this.known || (this.rows.length > 0);
        },
        // Nothing at all, not nothing that matches: the card says what would be here and how
        // to make the first one
        empty_big: function () {
            if ((this.framed === false) || (this.empty_title === '') || (this.is_read === false)) {
                return false;
            }
            return (this.total === null) ? (this.rows.length === 0) : (this.total === 0);
        },
        // The column a phone's card draws top right, as the row's state; null for none
        state_column: function () {
            return this.framed ? (this.columns_shown.find(v => v.phone === 'state') || null) : null;
        },
        // The columns with something to say in a row: one empty in every row, or taken over by a
        // spread cell in every row, is left out, its header too, rather than stand as a bare header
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
        // The thing of this list the address names, as its step there; null for none, or for the
        // form of a new one
        key_now: function () {
            if ((this.under === null) || (page_under.at.length <= this.under.length) || (page_under.holds(this.under) === false)) {
                return null;
            }
            const key = page_under.at[this.under.length];
            return (key === 'new') ? null : key;
        },
        // The row whose page is open
        row_now: function () {
            if (this.key_now === null) {
                return null;
            }
            const rows = (this.rows_all === null) ? this.rows : this.rows_all;
            return rows.find(v => (page_under.step_of(this.key_of(v)) === this.key_now)) || null;
        },
        // What the address names and the list, once read, has not; null when nothing is amiss
        missing: function () {
            if ((this.known === false) || (this.row_now !== null)) {
                return null;
            }
            return (this.key_now === null) ? this.form_missing : this.key_now;
        },
        // The step of a new one's form, when the address asks for it and the page has none: a form
        // that is there named itself (under_page)
        form_missing: function () {
            const at = (this.under === null) ? null : this.under.concat(['new']);
            return ((at !== null) && page_under.holds(at) && (page_under.name_of(at) === '')) ? 'new' : null;
        },
        // What the page says of the row: every column after its name and its state that has
        // anything to say for it, never one a spread cell took over
        columns_page: function () {
            const row = this.row_now;
            const taken = this.spread_over(row).concat([this.columns[0].key]);
            return this.columns.filter(v => (taken.includes(v.key) === false) && (v !== this.state_of(row)) && said(v, row));
        },
        band_style: function () {
            return {left: `${this.band.left}px`, top: `${this.band.top}px`, width: `${this.band.width}px`, height: `${this.band.height}px`};
        },
        all_ticked: function () {
            const rows = this.rows.filter(v => this.tickable_of(v));
            return (rows.length > 0) && rows.every(v => this.ticked.has(this.key_of(v)));
        },
    },
    methods: {
        key_of: function (row) {
            return (typeof this.row_key === 'function') ? this.row_key(row) : row[this.row_key];
        },
        fold_name: function (column) {
            return Number.isFinite(column.fold) ? column.key : undefined;
        },
        // The width of a column, its cells' padding added to its room; none for the name's
        room_of: function (column) {
            return (column.room === undefined) ? null : {width: `calc(${column.room}ch + var(--cell-pad))`};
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
        // Whether the page has rows of its own under this one: its slot renders something. The
        // row whose page is open has them there
        below_of: function (row) {
            if ((this.$slots.below === undefined) || (row === this.row_now)) {
                return false;
            }
            return nodes_drawn(this.$slots.below({row}));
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
        // Whether a click on the row opens something: its own page, or the page's own answer
        opens_of: function (row) {
            return (this.on_row !== null) || ((this.under !== null) && ((this.opens === null) || this.opens(row)));
        },
        acts_of: function (row) {
            return (this.acts === null) || this.acts(row);
        },
        // Whether the rows end in a ⋯: a framed card's always, others where their actions' own
        // column is folded away
        menu_shown: function (folded) {
            return this.has_actions && (this.framed || folded.includes('actions'));
        },
        // Whether a row's menu has a line in it: Open, or something the row can do now
        menu_of: function (row) {
            return this.acts_of(row) && (this.opens_of(row) || nodes_drawn(this.$slots.actions({row, ask: this.ask})));
        },
        at_of: function (row) {
            return this.under.concat([page_under.step_of(this.key_of(row))]);
        },
        name_said: function (row) {
            return (this.name_of === null) ? String(row[this.columns[0].key]) : this.name_of(row);
        },
        // The column whose cell is the row's state, said beside the name on its page
        state_of: function (row) {
            return this.columns.find(v => (v.phone === 'state') && said(v, row)) || null;
        },
        // A click on the row; one on a link, a button or a box inside it is theirs
        row_click: function (row, event) {
            if (this.opens_of(row) && (event.target.closest('a, button, input, select, label, textarea') === null)) {
                this.row_open(row, event);
            }
        },
        row_open: function (row, event) {
            if (this.on_row !== null) {
                this.on_row(row, event);
                return;
            }
            page_under.open(this.at_of(row), this.name_said(row));
        },
        row_classes: function (row) {
            const out = {foldable: this.opens_of(row), chosen: (this.chosen !== null) && this.chosen(row)};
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
            return (shown + ((this.selected !== undefined) ? 1 : 0) + actions + (this.menu_shown(folded) ? 1 : 0));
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
        gap_style: function (px) {
            return {height: `${px}px`};
        },
        // Where each block of a long table begins, in px from the top of its first row, and after
        // them where the last one ends
        block_tops: function () {
            const out = [0];
            for (let i = 0, end = Math.ceil(this.rows_shown.length/BLOCK); i < end; ++i) {
                const count = Math.min(BLOCK, this.rows_shown.length - i*BLOCK);
                out.push(out[i] + (this.px_by_block.has(i) ? this.px_by_block.get(i) : count*this.row_px));
            }
            return out;
        },
        // After every scroll and every change of the page: once what is seen of a long table is
        // half of SPARE_PX from where it was, the rows for it are drawn
        rows_look: function () {
            const body = this.$refs.body;
            if ((this.is_long === false) || (this.held !== null) || !body || (this.$el.clientWidth === 0)) {
                return;
            }
            this.rows_measure();
            const scroller = scroller_of(this.$el);
            const seen = view_of(scroller);
            const top = body.getBoundingClientRect().top;
            const view = {top: seen.top - top, bottom: seen.bottom - top};
            if (Math.max(Math.abs(view.top - this.view.top), Math.abs(view.bottom - this.view.bottom)) < SPARE_PX/2) {
                return;
            }
            const box = scroller || document.scrollingElement;
            this.held = (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) ? {tr: null} : this.row_held();
            this.view = view;
        },
        // The first row in view, to be put back where it is once rows were drawn over it: they are
        // rarely as tall as the gap they take the place of. null with the table's head in view:
        // nothing over the rows changes then
        row_held: function () {
            const top = view_of(scroller_of(this.$el)).top;
            if (this.$refs.body.getBoundingClientRect().top >= top) {
                return null;
            }
            const tr = this.trs_drawn().find(v => v.getBoundingClientRect().bottom > top);
            return (tr === undefined) ? null : {tr, top: tr.getBoundingClientRect().top};
        },
        view_settle: function () {
            const held = this.held;
            this.held = null;
            if (!this.$refs.body) {
                return;
            }
            const box = scroller_of(this.$el) || document.scrollingElement;
            if ((held !== null) && (held.tr === null)) {
                box.scrollTop = box.scrollHeight;
            }
            else if ((held !== null) && held.tr.isConnected) {
                box.scrollTop += held.tr.getBoundingClientRect().top - held.top;
            }
            this.look_soon();
        },
        trs_drawn: function () {
            return Array.from(this.$refs.body.querySelectorAll(':scope > tr[data-row]'));
        },
        // How tall the rows on the page are, kept for the gap that takes their place. At another
        // width names wrap anew, and what was measured before is let go
        rows_measure: function () {
            const trs = this.trs_drawn();
            const {from, to} = this.drawn;
            if (trs.length !== to - from) {
                return;
            }
            if (this.measured_width !== this.$el.clientWidth) {
                this.measured_width = this.$el.clientWidth;
                this.px_by_block.clear();
                this.row_px = px_between(trs[0], trs.at(-1))/trs.length;
            }
            for (let i = from; i < to; i += BLOCK) {
                this.px_by_block.set(i/BLOCK, px_between(trs[i - from], trs[Math.min(to, i + BLOCK) - 1 - from]));
            }
        },
        // The row of a key is drawn, for a page about to bring it into view: in a long table it may
        // not be there, so the page goes to where it stands
        row_draw: async function (key) {
            const index = this.rows_shown.findIndex(v => (this.key_of(v) === key));
            if ((this.is_long === false) || (index === -1)) {
                return;
            }
            const scroller = scroller_of(this.$el);
            const seen = view_of(scroller);
            const block = Math.floor(index/BLOCK);
            const top = this.$refs.body.getBoundingClientRect().top + this.block_tops()[block] + (index - block*BLOCK)*this.row_px;
            const box = scroller || document.scrollingElement;
            box.scrollTop += top - (seen.top + seen.bottom)/2;
            this.rows_look();
            await this.$nextTick();
        },
        look_scrolled: function (event) {
            if (event.target.contains(this.$el)) {
                this.rows_look();
            }
        },
        // On the next frame: the table changed inside the observer's own call is a loop to Chrome
        look_soon: function () {
            cancelAnimationFrame(this.look_frame);
            this.look_frame = requestAnimationFrame(this.rows_look);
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
            const tr = event.target.closest('tr[data-row]');
            this.banding = {from_x: event.clientX - body.left, from_y: event.clientY - body.top, from_row: (tr === null) ? null : Number(tr.dataset.row), x: event.clientX, y: event.clientY, on: false, before: this.selected.slice(), kept, frame: null, scroller: scroller_of(this.$el)};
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
                if ((rect.bottom - body.top > top) && (rect.top - body.top < bottom)) {
                    crossed.push(Number(tr.dataset.row));
                }
            }

            // The row it began on, in a long table, may have left the page since: it is crossed all
            // the same, and so is every row from it to the ones on the page
            if ((crossed.length > 0) && (banding.from_row !== null) && this.is_long) {
                crossed.push(banding.from_row);
            }
            const rows = (crossed.length === 0) ? [] : this.rows_shown.slice(Math.min(...crossed), Math.max(...crossed) + 1);
            const kept = new Set(banding.kept);
            const keys = banding.kept.concat(rows.filter(v => this.tickable_of(v)).map(v => this.key_of(v)).filter(v => (kept.has(v) === false)));
            if ((keys.length !== this.selected.length) || keys.some(v => (this.ticked.has(v) === false))) {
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
            this.answered = this.key_now;
            this.asking = null;
            action();
        },
    },
};

// Which rows of a long table are on the page, and how tall the others are over and under them:
// whole blocks, those in view and SPARE_PX around it, or the nearest one for a view past the rows
//
//     view     {top, bottom}: what is seen of the rows, in px from the top of the first
//     tops     where each block begins, and after them where the last one ends (block_tops)
//     count    how many rows there are
function rows_drawn_from_view(view, tops, count)
{
    const last = tops.length - 2;
    const from = Math.max(0, tops.findLastIndex(v => v <= Math.min(tops[last], view.top - SPARE_PX)));
    const past = tops.findIndex(v => v >= Math.max(tops[1], view.bottom + SPARE_PX));
    const to = (past === -1) ? (last + 1) : past;
    return {from: from*BLOCK, to: Math.min(count, to*BLOCK), above: tops[from], below: tops[last + 1] - tops[to]};
}

// The part of the window a box that scrolls shows, all of it for the window itself (null)
function view_of(scroller)
{
    if (scroller === null) {
        return {top: 0, bottom: window.innerHeight};
    }
    const rect = scroller.getBoundingClientRect();
    return {top: Math.max(0, rect.top), bottom: Math.min(window.innerHeight, rect.bottom)};
}

function px_between(first, last)
{
    return last.getBoundingClientRect().bottom - first.getBoundingClientRect().top;
}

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
