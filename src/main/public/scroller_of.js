// The nearest box around an element that scrolls up and down; null for the window
function scroller_of(element)
{
    for (let at = element.parentElement; at !== null; at = at.parentElement) {
        const overflow = getComputedStyle(at).overflowY;
        if ((overflow === 'auto') || (overflow === 'scroll')) {
            return at;
        }
    }
    return null;
}

export default scroller_of;
