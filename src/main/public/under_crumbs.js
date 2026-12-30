// The crumbs of a page with something open under its list (page_under): the page's own, its last
// one now a way back to the list, then a step for each thing open, the last where you are. On a
// category's page, whose list has no crumb but the category itself, that one is the way back.
//
//     trail    the page's crumbs, as page_crumbs makes them
//     under    page_under: {at, lost, name_of, title_of}
//
//     [{label, to}]    to is what a click opens, {page: 'under', at: […]} for a step of these;
//                      null for the last, whose title is what the head calls it
function under_crumbs(trail, under)
{
    if (under.at.length === 0) {
        return trail;
    }
    const out = trail.map((v, i) => (i === trail.length - 1) ? {label: v.label, to: {page: 'under', at: []}} : v);
    // A step with no name is the word of a list between (machines), or one still being read
    for (let i = 1; i < under.at.length; ++i) {
        const at = under.at.slice(0, i);
        if (under.name_of(at) !== '') {
            out.push({label: under.name_of(at), to: {page: 'under', at}});
        }
    }
    // One that is not on its list has only its address to be called by
    const label = under.name_of(under.at) || (under.lost ? under.at[under.at.length - 1] : '…');
    out.push({label, to: null, title: under.title_of(under.at) || label});
    return out;
}

export default under_crumbs;
