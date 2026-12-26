// What is not a log to read line by line, as the agent has it (src/agent/src/logline_files.js)
const RE_SKIPPED = /^\.|\.(gz|xz|bz2|zst|zip|lz4|7z)$/i;
// So many are told by name
const NAMED = 3;

// Which files of a folder the agent will read, for the list the folder is picked from: all of them,
// or those a pattern of their names fits.
//
//     ['error.log', 'access.log'], ''              -> '2 files to read: access.log, error.log'
//     ['access.log', 'notes.txt'], '*.log'         -> '1 file fits: access.log'
//     ['1', '2', '3', '4', '5'], ''                -> '5 files to read: 1, 2, 3 and 2 more'
//     ['notes.txt'], '*.log'                       -> 'No file in it fits *.log yet.'
function log_files_said(names, pattern)
{
    const parts = pattern.split('*').map(v => v.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp((pattern === '') ? '' : `^${parts.join('.*')}$`);
    const read = names.filter(v => (RE_SKIPPED.test(v) === false) && re.test(v)).sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
    if (read.length === 0) {
        return (pattern === '') ? 'No file in it to read yet.' : `No file in it fits ${pattern} yet.`;
    }
    const said = (pattern === '') ? plural(read.length, 'file to read', 'files to read') : plural(read.length, 'file fits', 'files fit');
    const more = (read.length > NAMED) ? ` and ${(read.length - NAMED).toLocaleString('en-US')} more` : '';
    return `${read.length.toLocaleString('en-US')} ${said}: ${read.slice(0, NAMED).join(', ')}${more}`;
}

function plural(count, one, many)
{
    return (count === 1) ? one : many;
}

export default log_files_said;
