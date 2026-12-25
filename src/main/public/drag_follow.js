import clamp from './clamp.js';
import scroller_of from './scroller_of.js';

// How far a press moves before it is a drag: a click by a hand that shakes stays a click
const DRAG_FROM_PX = 5;
// How near the top or the bottom of what scrolls a drag scrolls it on, and by how much at most
// each frame
const EDGE_PX = 48;
const SCROLL_MAX_PX = 16;

// A press followed until it is let go, a drag once it has moved a few pixels. The dragging is the
// pointer's, a mouse or a finger, never the browser's own drag: the page stops that one
// everywhere (serviceman.js), since Chrome on Wayland can hold it, and every click with it.
//
//     event       the pointerdown it begins with, its currentTarget what is dragged
//     handlers    move(at)    where it is now, said again as what is under it scrolls
//                 drop(at)    it was let go there
//                 cancel()    Escape was pressed, or the browser took the pointer
//
// `at` is {x, y, left, top, width}: the pointer, and where a copy of what is dragged stands, held
// where it was pressed and as wide, all in the window's pixels.
// Nothing is said of a press that never became a drag. Answers with a function that ends it, for
// what is dragged is going away.
function drag_follow(event, handlers)
{
    let is_drag = false;
    let frame = null;
    let x = event.clientX;
    let y = event.clientY;

    const from = {x, y};
    const box = event.currentTarget.getBoundingClientRect();
    const pointer = event.pointerId;
    const scroller = scroller_of(event.currentTarget);

    if (event.button === 0) {
        window.addEventListener('pointermove', pointer_moved);
        window.addEventListener('pointerup', pointer_up);
        window.addEventListener('pointercancel', pointer_cancelled);
        window.addEventListener('keydown', key_down, true);
        window.addEventListener('scroll', scrolled, true);
    }
    return end;

    function at_now() {
        return {x, y, left: box.left + x - from.x, top: box.top + y - from.y, width: box.width};
    }

    function pointer_moved(event) {
        if (event.pointerId !== pointer) {
            return;
        }
        x = event.clientX;
        y = event.clientY;
        if (is_drag === false) {
            if (Math.hypot(x - from.x, y - from.y) < DRAG_FROM_PX) {
                return;
            }
            is_drag = true;
            frame = requestAnimationFrame(edge_scroll);
        }
        handlers.move(at_now());
    }

    // Held near an edge, it scrolls what it is dragged over, the faster the nearer
    function edge_scroll() {
        const room = (scroller === null) ? {top: 0, bottom: window.innerHeight} : scroller.getBoundingClientRect();
        const past = Math.min(0, y - room.top - EDGE_PX) + Math.max(0, y - room.bottom + EDGE_PX);
        if (past !== 0) {
            (scroller || window).scrollBy(0, clamp(-SCROLL_MAX_PX, SCROLL_MAX_PX, Math.round(past/3)));
        }
        frame = requestAnimationFrame(edge_scroll);
    }

    // Scrolled under it, by the edge or by a wheel, it is over something else
    function scrolled() {
        if (is_drag) {
            handlers.move(at_now());
        }
    }

    function pointer_up(event) {
        if (event.pointerId !== pointer) {
            return;
        }
        x = event.clientX;
        y = event.clientY;
        end();
        if (is_drag) {
            click_swallow();
            handlers.drop(at_now());
        }
    }

    function pointer_cancelled(event) {
        if (event.pointerId === pointer) {
            cancel();
        }
    }

    function key_down(event) {
        if (is_drag && (event.key === 'Escape')) {
            event.stopPropagation();
            cancel();
        }
    }

    function cancel() {
        end();
        if (is_drag) {
            handlers.cancel();
        }
    }

    function end() {
        cancelAnimationFrame(frame);
        window.removeEventListener('pointermove', pointer_moved);
        window.removeEventListener('pointerup', pointer_up);
        window.removeEventListener('pointercancel', pointer_cancelled);
        window.removeEventListener('keydown', key_down, true);
        window.removeEventListener('scroll', scrolled, true);
    }
}

// A drag let go over what it began on is a click to the browser, sent with the pointer's going
// up: it is not one to the page
function click_swallow()
{
    window.addEventListener('click', click_stop, true);
    setTimeout(() => window.removeEventListener('click', click_stop, true));
}

function click_stop(event)
{
    event.stopPropagation();
    event.preventDefault();
}

export default drag_follow;
