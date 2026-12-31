// Where an address of Apps is since Services took that page in: the list for /apps, a form of a new
// app for /apps/new/github, and an app's page for /apps/crm, which was its settings, its Data for
// /apps/crm/data; and the topic Services for Apps' own, /docs/apps. A link kept from before, in a
// browser or in a note, leads there; null for any other address.
//
//     pathname   as the request has it, its names encoded as they came
function apps_path_now(pathname)
{
    const [, pane, name, tab] = pathname.split('/');
    if ((pane === 'docs') && (name === 'apps') && (tab === undefined)) {
        return '/docs/services';
    }
    if (pane !== 'apps') {
        return null;
    }
    if ((name === undefined) || (name === '')) {
        return '/services';
    }
    if (name === 'new') {
        return `/services/new${((tab === undefined) || (tab === '')) ? '' : `/${tab}`}`;
    }
    return `/services/${name}/${(tab === 'data') ? 'data' : 'settings'}`;
}

module.exports = apps_path_now;
