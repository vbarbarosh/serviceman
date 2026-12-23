// A chip picked at the edge of a row that scrolls, as every row of chips does on a phone, comes to
// the middle of the row, the chips on either side of it in reach, as the tab picked does
// (tab_ink). The row alone moves, never the page; one with room for all its chips stays.
//
//     root    where the presses are heard: the document
function chips_follow(root)
{
    root.addEventListener('click', function (event) {
        const chip = (event.target instanceof Element) ? event.target.closest('.dt-chips > .chip') : null;
        if (chip === null) {
            return;
        }
        const row = chip.parentElement;
        const from = chip.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
        row.scrollTo({left: from - (row.clientWidth - chip.offsetWidth)/2});
    });
}

export default chips_follow;
