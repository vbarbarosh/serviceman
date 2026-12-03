const docker_folder_marks = require('./docker_folder_marks');

// A docker folder's env with serviceman's block holding the databases it picked, each
// `<env>="<value>"` as compose's env_file reads it back. Every line outside the block stays as
// it was; the block stays where it was, or goes at the end, where it is read last and so wins
// over a line of the same name above it. No picks: no block, and the rest as it was. A block
// whose end line was taken away runs to the end of the text.
//
//     text    the env file as it is, '' when there is none
//     picked  {<env>: <value>}, as database_env gives it
//
//     docker_folder_env_from_picked('TZ=UTC\n', {DATABASE_URL: 'mysql://shop:pw@serviceman-db-mysql-1:3306/shop'})
//     'TZ=UTC\n# serviceman: …\nDATABASE_URL="mysql://shop:pw@serviceman-db-mysql-1:3306/shop"\n# serviceman: end\n'
function docker_folder_env_from_picked(text, picked)
{
    const names = Object.keys(picked);
    const block = (names.length === 0) ? [] : [docker_folder_marks.env_begin].concat(names.map(v => `${v}=${env_text(picked[v])}`), [docker_folder_marks.env_end]);
    const lines = (text === '') ? [] : text.split('\n');
    // A last line with its line break gives an empty piece after it: it is put back at the end
    const ended = (lines.length > 0) && (lines[lines.length - 1] === '');
    if (ended) {
        lines.pop();
    }
    const kept = [];
    let at = null;
    let inside = false;
    let last_kept = false;
    for (const line of lines) {
        last_kept = false;
        if (inside) {
            inside = (line.trimEnd() !== docker_folder_marks.env_end);
            continue;
        }
        if (line.trimEnd() === docker_folder_marks.env_begin) {
            at = (at === null) ? kept.length : at;
            inside = true;
            continue;
        }
        kept.push(line);
        last_kept = true;
    }
    if ((at === null) && (block.length === 0)) {
        return text;
    }
    const where = (at === null) ? kept.length : at;
    const joined = kept.slice(0, where).concat(block, kept.slice(where));
    if (joined.length === 0) {
        return '';
    }
    // The person's last line, written with no line break after it, is left so
    const bare = (ended === false) && last_kept && ((where < kept.length) || (block.length === 0));
    return joined.join('\n') + (bare ? '' : '\n');
}

// A value as compose's env_file reads it back, written as compose_from_image.js writes the
// page's: in double quotes, with \, ", $ and the line breaks escaped
function env_text(value)
{
    return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '$$$$').replace(/\n/g, '\\n').replace(/\r/g, '\\r') + '"';
}

module.exports = docker_folder_env_from_picked;
