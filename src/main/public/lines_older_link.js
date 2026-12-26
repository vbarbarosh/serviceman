import logline_link from './logline_link.js';

// How far back it looks: as far as the longest of the viewer's own ranges
const BACK_MS = 30*86400000;

// The address of Logline's viewer at the lines a service wrote before the ones its Logs tab
// shows. The viewer opens at its range's end, so on the line the tab's list begins with, and
// reads further back as one scrolls up. What the list is narrowed to goes along. null while
// Logline is not set.
//
//     service    a service of the status: {name, remotes}
//     before     the time of the first line shown, in ms; with none shown, how far back the tab
//                looked
//     find       what a line holds; '' for any
//     labels     [{name, value}], the lines kept are those with every one
function lines_older_link(logline, service, {before, find, labels})
{
    const link = logline_link(logline, 'service', service.name, service.remotes);
    if (link === null) {
        return null;
    }
    const url = new URL(link);

    // The viewer counts in whole seconds: up to the end of the line's own
    const until = (Math.floor(before/1000) + 1)*1000;
    url.searchParams.delete('range');
    url.searchParams.set('since', new Date(until - BACK_MS).toISOString());
    url.searchParams.set('until', new Date(until).toISOString());
    if (find !== '') {
        url.searchParams.set('q', find);
    }

    // Two values of one label are either of them there: one picked here takes the place of the
    // service's own
    const own = url.searchParams.getAll('label').filter(v => (labels.some(vv => v.startsWith(`${vv.name}:`)) === false));
    url.searchParams.delete('label');
    for (const label of own.concat(labels.map(v => `${v.name}:${v.value}`))) {
        url.searchParams.append('label', label);
    }
    return url.toString();
}

export default lines_older_link;
