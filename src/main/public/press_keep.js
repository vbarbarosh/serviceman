import scroller_of from './scroller_of.js';

// The controls whose press changes something where they stand: a chip that filters, a toggle, a
// disclosure, a check, a choice, a field. A link, a tab or a button that opens another place
// is not one of them: its page moves on purpose.
const IN_PLACE = 'button.board-cell, button.chip, button[aria-pressed], button[aria-expanded], input, select, textarea, summary, label';

// What is typed in a terminal or an editor goes to a field of its own, out of sight, that follows
// the cursor: it moves a line down at every Enter, and nothing around it did
const CURSOR_FIELDS = '.ace_editor, .xterm';

// How long a press's changes may still move its control: an answer it waits for lands within it
const HOLD_MS = 1500;

// The keys that scroll a page, outside a field: the reader's own move ends the hold
const SCROLL_KEYS = ['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp', ' '];

// The control the reader presses stays where it is on the screen, and what the press changes
// above it, under it or beside it moves around it: a chip that shows a row more, a check that
// brings a bar, a filter that leaves fewer rows. Left to itself, the browser keeps a place of
// its own choosing, an element above or below, and stops at an end that came nearer: either
// way the control jumps under the pointer. So its place is noted as it is pressed, and for a
// moment after, frame by frame, the box that scrolls it is scrolled by however far it moved;
// an end too near for that gets room under its last line, and the room goes again as the
// reader scrolls back up. The reader's own scrolling, or a press anywhere, ends the hold; so does
// a page that moves the control on purpose, out from under what the press brought over it, and
// says so with a `place_moved` event on the control.
//
//     root    where the presses are heard: the document
function press_keep(root)
{
    let hold = null;
    function frame(own) {
        if (hold !== own) {
            return;
        }
        if ((own.control.isConnected === false) || (performance.now() > own.until)) {
            hold = null;
            room_trim(own.box);
            return;
        }
        const moved = own.control.getBoundingClientRect().top - own.top;
        if (Math.abs(moved) >= 1) {
            scroll_by(own.box, moved);
        }
        requestAnimationFrame(() => frame(own));
    }
    function press(event) {
        const target = (event.target instanceof Element) ? event.target : null;
        const control = ((target === null) || (target.closest(CURSOR_FIELDS) !== null)) ? null : target.closest(IN_PLACE);
        if ((control === null) || (root.contains(control) === false)) {
            hold = null;
            return;
        }
        const own = {control, box: scroller_of(control), top: control.getBoundingClientRect().top, until: performance.now() + HOLD_MS};
        hold = own;
        room_follow(own.box);
        requestAnimationFrame(() => frame(own));
    }
    function let_go() {
        hold = null;
    }
    function key(event) {
        const field = (event.target instanceof Element) && (event.target.closest('input, textarea, select, [contenteditable]') !== null);
        if ((field === false) && SCROLL_KEYS.includes(event.key)) {
            hold = null;
        }
    }
    root.addEventListener('click', press, true);
    root.addEventListener('input', press, true);
    root.addEventListener('change', press, true);
    root.addEventListener('pointerdown', let_go, true);
    root.addEventListener('wheel', let_go, {capture: true, passive: true});
    root.addEventListener('touchmove', let_go, {capture: true, passive: true});
    root.addEventListener('place_moved', let_go, true);
    root.addEventListener('keydown', key, true);
}

// The room each box was given under its last line, and its own padding there before it
const rooms = new WeakMap();

// A box scrolled by `by` px, as far as it goes; what is past its end it is given as room first.
// box: null for the window.
function scroll_by(box, by)
{
    const scroller = (box === null) ? document.scrollingElement : box;
    const end = scroller.scrollHeight - scroller.clientHeight;
    const short = scroller.scrollTop + by - end;
    if (short > 0) {
        room_set(scroller, room_of(scroller) + short);
    }
    scroller.scrollTop += by;
}

// Room given, the box watched: what of it the reader no longer sees is taken back as they scroll
// up, never more, so the place they look at does not move
function room_follow(box)
{
    const scroller = (box === null) ? document.scrollingElement : box;
    if (rooms.has(scroller)) {
        return;
    }
    rooms.set(scroller, {room: 0, padding: null});
    const target = (box === null) ? window : box;
    target.addEventListener('scroll', () => room_trim(box), {passive: true});
}

// The room under the box's last line that the reader does not see now taken back: the place
// they look at stays, and the end comes back to the last line as they scroll up
function room_trim(box)
{
    const scroller = (box === null) ? document.scrollingElement : box;
    const room = room_of(scroller);
    if (room === 0) {
        return;
    }
    const below = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    room_set(scroller, room - Math.min(room, Math.max(0, below)));
}

function room_of(scroller)
{
    const kept = rooms.get(scroller);
    return (kept === undefined) ? 0 : kept.room;
}

// The box's padding under its last line, its own and the room on top of it
function room_set(scroller, room)
{
    const kept = rooms.get(scroller);
    if (kept.padding === null) {
        kept.padding = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
    }
    kept.room = Math.max(0, Math.round(room));
    scroller.style.paddingBottom = (kept.room === 0) ? '' : `${kept.padding + kept.room}px`;
}

export default press_keep;
