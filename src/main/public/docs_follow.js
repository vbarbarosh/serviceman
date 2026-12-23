// A press of a link to Documentation, wherever it stands, the book in a section's head, the list
// of topics or a doc's own words, opens it in this page: the address changes, and `popstate`
// tells whoever draws by the address, as the browser's Back does. A press with ctrl, shift or
// alt, or of a link with a tab of its own, is the browser's.
//
//     root    where the presses are heard: the document
function docs_follow(root)
{
    root.addEventListener('click', function (event) {
        const link = (event.target instanceof Element) ? event.target.closest('a[href="/docs"], a[href^="/docs/"]') : null;
        if ((link === null) || (link.target !== '') || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
            return;
        }
        event.preventDefault();
        // The page open already is no step to go back through: a press of its link leads to its top
        if (link.href === window.location.href) {
            window.history.replaceState(null, '', link.href);
        }
        else {
            window.history.pushState(null, '', link.href);
        }
        window.dispatchEvent(new PopStateEvent('popstate', {state: null}));
    });
}

export default docs_follow;
