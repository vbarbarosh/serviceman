// The room a thin scrollbar takes beside what it scrolls, on the page's root as --scroll-room: 0px
// where it lies over the page, as on a phone. It is a part of the margin at the right of what
// scrolls (--page-end), so the cards end under the end of the bar. The browser's zoom changes it,
// and is a resize
function scroll_room()
{
    const box = document.createElement('div');
    box.style.cssText = 'position: absolute; visibility: hidden; width: 100px; overflow-y: scroll; scrollbar-width: thin;';
    document.body.append(box);
    document.documentElement.style.setProperty('--scroll-room', `${box.offsetWidth - box.clientWidth}px`);
    box.remove();
}

export default scroll_room;
