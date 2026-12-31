// What differs between two lists of texts, a change each. One text gone and one come are the same one changed;
// more of them are said each by itself. They are compared whole, and said as `said` gives them
function texts_changed(label, was, now, said = String)
{
    const gone = was.filter(v => (v !== '') && (now.includes(v) === false));
    const come = now.filter(v => (v !== '') && (was.includes(v) === false));
    if ((gone.length === 1) && (come.length === 1)) {
        return [`${label} ${said(gone[0])} → ${said(come[0])}`];
    }
    return gone.map(v => `${label} ${said(v)} removed`).concat(come.map(v => `${label} ${said(v)} added`));
}

export default texts_changed;
