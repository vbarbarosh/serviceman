import scroller_of from './scroller_of.js';

// A tab whose head is of another height than the head of the tab before it opens at the page's
// top: on a phone the whole head stands on the tab it opens on alone (item-brief), and a page left
// scrolled as it was would show the new tab from its middle. A head as tall as before leaves the
// page where it is, its tabs under the finger that pressed one.
//
//     card     the head's card, asked before the page is drawn anew
//     drawn    when it is: this.$nextTick()
async function page_at_top(card, drawn)
{
    const tall = card.offsetHeight;

    await drawn;
    if (card.offsetHeight !== tall) {
        (scroller_of(card) || document.scrollingElement).scrollTop = 0;
    }
}

export default page_at_top;
