// The tabs' names as their tab bar says them
const REMOTE_TABS = {overview: 'Overview', services: 'Services', databases: 'Databases', configure: 'Configure', settings: 'Settings', logs: 'Logs', files: 'Files', docker: 'Docker', firewall: 'Firewall', processes: 'Processes', disks: 'Disks', packages: 'Packages', vulnerabilities: 'Vulnerabilities', shell: 'Shell', install: 'Install'};
// A form that opens over a category, by the page it is
const FORMS = {'new-service': 'New service', 'new-remote': 'New remote', 'new-database': 'New database', join: 'Let machines join'};

// The crumbs after the first one for what the page shows: each step down from the category to
// where you are. A step's `to` is what a click on it opens; the last one is where you are, and
// has none. A service's and a machine's is its name alone, whatever its tab: its tabs stand beside
// it in the bar, and the name is the page's title, `head` (bar_item); so are a database's, its data
// browsed too, and Updates (page_head).
//
//     place   {page, name, title, tab, file, under}: page is 'list', 'service', 'remote',
//             'database', 'new-service', 'new-remote', 'new-database', 'join' or 'updates'; name and
//             title of the service, machine or database open ('' when none, a title of '' shows
//             the name); tab its open tab; a database's is 'browse' when its data is browsed; file
//             the name of a machine's SQLite file browsed, under its Files ('' or none for none);
//             under: whether something is open under a machine's tab, in place of its bar: the tab
//             is a step of the way back then
//
//     [{label, to, head}]   to is {page, name, tab}, or null for the last
function page_crumbs(place)
{
    if (place.page === 'updates') {
        return [{label: 'Updates', to: null, head: true}];
    }
    if (FORMS[place.page] !== undefined) {
        return [{label: FORMS[place.page], to: null}];
    }
    // A database's data, browsed, is under its page: the database goes back to it
    if ((place.page === 'database') && (place.tab === 'browse')) {
        return [{label: (place.title === '') ? place.name : place.title, to: {page: 'database', name: place.name, tab: place.title}}, {label: 'Browse', to: null, head: true}];
    }
    if (place.page === 'database') {
        return [{label: (place.title === '') ? place.name : place.title, to: null, head: true}];
    }
    const label = (place.title === '') ? place.name : place.title;
    if (place.page === 'service') {
        return [{label, to: null, head: true}];
    }
    if (place.page !== 'remote') {
        return [];
    }

    // A SQLite file browsed is under its machine's Files: Files goes back to its folder
    if ((place.tab === 'files') && (typeof place.file === 'string') && (place.file !== '')) {
        return [{label, to: {page: 'remote', name: place.name, tab: 'overview'}}, {label: REMOTE_TABS.files, to: {page: 'remote', name: place.name, tab: 'files'}}, {label: place.file, to: null, head: true}];
    }
    if ((place.under !== true) || (place.tab === 'overview') || (REMOTE_TABS[place.tab] === undefined)) {
        return [{label, to: null, head: true}];
    }
    return [{label, to: {page: 'remote', name: place.name, tab: 'overview'}}, {label: REMOTE_TABS[place.tab], to: null}];
}

export default page_crumbs;
