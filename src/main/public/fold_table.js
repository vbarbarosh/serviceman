import scroller_of from './scroller_of.js';

// The most a column is wider than what is in it, in pixels
const GAP_MOST = 28;

// A table that keeps every column while it fits, and folds columns away only where it does not,
// for the row's whole view to show: the least needed first, as many as it must at that width (the
// rulebook's UI-21 to UI-23). It measures, never guesses: each column's one-line width against
// its own room, again on a resize and after every change of the rows.
//
// In a room wider than it, a row's cells stay together, its actions right after the last of them:
// each column is a little wider than what is in it, and the rest of the room is left at the end
// of the rows, however wide the window is.
//
// The table goes in the slot. A cell of a column that may fold carries `data-fold` with the
// column's name, its header cell too; `order` names those columns, the least needed first. A
// column with no `data-fold` (what a row is, its state) never folds. The slot is given:
//   folded         the names folded now, in `order`'s order
//   span           the columns shown now, for a full-width cell's colspan
// A cell that spreads over the columns after it carries `data-spread` with their names: its
// colspan is set here, to those shown now, and what it says is left out of the measure, so it
// wraps in the room it gets.
const fold_table = {
    template: `
<div ref="room" class="fold-room">
    <slot :folded="folded" :span="span"/>
</div>
`,
    props: ['order'],
    data: function () {
        return {folded: [], span: 0};
    },
    mounted: function () {
        // Measured on the next frame and only for a new width: folding changes the room's height,
        // and measuring inside the observer's own call made Chrome report a loop as an error
        this.observer = new ResizeObserver(this.resized);
        this.observer.observe(this.$refs.room);
        this.measure();
    },
    updated: function () {
        this.measure();
    },
    unmounted: function () {
        this.observer.disconnect();
        cancelAnimationFrame(this.frame);
    },
    methods: {
        resized: function () {
            const width = this.$refs.room.clientWidth;
            if (width === this.width) {
                return;
            }
            this.width = width;
            cancelAnimationFrame(this.frame);
            this.frame = requestAnimationFrame(() => this.measure());
        },
        // Every cell shown on one line for a moment, measured, and the columns that do not fit
        // hidden again before the browser paints. Names that wrap are shorter meanwhile, and the
        // browser scrolls after the rows it shows: the page is put back where it was, or a tick far
        // down a long list threw it thousands of rows away
        measure: function () {
            const room = this.$refs.room;
            const table = room.querySelector(':scope > table');
            const head = (table === null) ? null : table.querySelector('thead tr');
            if ((head === null) || (room.clientWidth === 0)) {
                return;
            }
            const scroller = scroller_of(table) || document.scrollingElement;
            const top = scroller.scrollTop;
            const cells = table.querySelectorAll('[data-fold]');
            for (const cell of cells) {
                cell.hidden = false;
            }
            for (const cell of head.children) {
                cell.style.width = '';
            }
            table.classList.remove('fold-set');
            const spreads = table.querySelectorAll('[data-spread]');
            for (const cell of spreads) {
                cell.colSpan = 1 + cell.dataset.spread.split(' ').length;
            }
            // A phone draws each row as a card, a line for each cell: nothing folds there
            const is_cards = (getComputedStyle(table).display === 'block');
            const folded = is_cards ? [] : this.folds_of(room, table, head);
            for (const cell of cells) {
                cell.hidden = folded.includes(cell.dataset.fold);
            }
            if (is_cards === false) {
                this.widths_set(room, table, head);
            }
            for (const cell of spreads) {
                cell.colSpan = 1 + cell.dataset.spread.split(' ').filter(v => folded.includes(v) === false).length;
            }
            if (scroller.scrollTop !== top) {
                scroller.scrollTop = top;
            }
            const span = (head.children.length - head.querySelectorAll('[hidden]').length);
            if (folded.join(' ') !== this.folded.join(' ')) {
                this.folded = folded;
            }
            if (span !== this.span) {
                this.span = span;
            }
        },
        // Each column as wide as what is in it and up to GAP_MOST more, the last one for the rest of
        // the room, --fold-rest, which numbers read from the right keep clear of. Where a long name
        // or a line cut with … leaves no room for that, what is over goes to those columns; a table
        // that cannot fit is left to the browser
        widths_set: function (room, table, head) {
            const cells = Array.from(head.children).filter(v => (v.hidden === false));
            const least = widths_of(table, cells, ['fold-measure']);
            const whole = widths_of(table, cells, ['fold-measure', 'fold-whole']);
            const spare = room.clientWidth - sum(least);
            const wanted = sum(whole) - sum(least);
            if (spare < 0) {
                return;
            }
            const gap = Math.min(GAP_MOST, Math.max(0, spare - wanted)/cells.length);
            const share = (wanted === 0) ? 0 : Math.min(1, spare/wanted);
            const widths = cells.map((v, i) => (least[i] + (whole[i] - least[i])*share + gap));
            for (let i = 0; i < cells.length - 1; ++i) {
                cells[i].style.width = `${widths[i]}px`;
            }
            table.style.setProperty('--fold-rest', `${Math.max(0, room.clientWidth - sum(widths))}px`);
            table.classList.add('fold-set');
        },
        // The columns that must fold for the table to fit its room, the least needed first
        folds_of: function (room, table, head) {
            table.classList.add('fold-measure');
            let width = table.offsetWidth;
            const widths = {};
            for (const cell of head.querySelectorAll('[data-fold]')) {
                widths[cell.dataset.fold] = ((widths[cell.dataset.fold] || 0) + cell.offsetWidth);
            }
            table.classList.remove('fold-measure');
            const out = [];
            for (const name of this.order) {
                if (width <= room.clientWidth) {
                    break;
                }
                out.push(name);
                width -= widths[name] || 0;
            }
            return out;
        },
    },
};

// How wide the columns are while the table has these classes
function widths_of(table, cells, names)
{
    table.classList.add(...names);
    const out = cells.map(v => v.getBoundingClientRect().width);
    table.classList.remove(...names);
    return out;
}

function sum(numbers)
{
    return numbers.reduce((total, v) => total + v, 0);
}

export default fold_table;
