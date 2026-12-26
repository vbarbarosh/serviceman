// Two dates of one file this close are the same: a tar carries whole seconds, and some disks
// keep every other one
const SAME_DATE_MS = 2000;

// The files a question names before it is answered; all are counted
const NAMED = 50;

// Which of the files dropped or picked are there already, in the folder they would land in: the
// question there_said puts in words, and rest, the ones that are not there.
//
//     files    [{file, dir}]: the browser's file, and its way under that folder, '' for none
//     items    that folder's own list, [{name, kind, size, mtime_ms}]
//     trees    for each folder of the drop that is a folder there, every name under it, [{type,
//              path, size, mtime_ms}], or null where they could not be read
//
// A folder that finds a file in its place is one of the files as they are counted, whatever is
// in it.
function there_in(files, items, trees)
{
    const held = new Map(items.map(v => [v.name, v]));
    for (const [top, tree] of Object.entries(trees)) {
        for (const item of ((tree === null) ? [] : tree)) {
            held.set(`${top}/${item.path}`, {kind: item.type, size: item.size, mtime_ms: item.mtime_ms});
        }
    }
    const found = {newer: [], other: [], same: []};
    const rest = [];
    const blocked = new Set();
    for (const item of files) {
        const top = item.dir.split('/')[0];
        const taken = held.get(top);
        if ((top !== '') && (taken !== undefined) && (taken.kind !== 'dir')) {
            if (blocked.has(top) === false) {
                blocked.add(top);
                found.other.push(taken_said(top, taken, null));
            }
            continue;
        }
        const name = (item.dir === '') ? item.file.name : `${item.dir}/${item.file.name}`;
        if (held.has(name) === false) {
            rest.push(item);
            continue;
        }
        const said = taken_said(name, held.get(name), {size: item.file.size, mtime_ms: item.file.lastModified});
        found[said.standing].push(said);
    }
    const all = found.newer.concat(found.other, found.same);
    return {
        files: rest.length + all.length,
        there: all.length,
        newer: found.newer.length,
        same: found.same.length,
        names: all.slice(0, NAMED),
        unsure: Object.keys(trees).filter(v => trees[v] === null),
        rest,
    };
}

function taken_said(path, taken, from)
{
    const file = (taken.kind === 'file');
    const out = {path, kind: taken.kind, size: file ? taken.size : null, mtime_ms: file ? taken.mtime_ms : null, from};
    out.standing = standing_of(out);
    return out;
}

// How a file there stands to the one that would take its place: newer, the same by size and
// date, or other, which is older, or no file, or one with no date
function standing_of(said)
{
    if ((said.mtime_ms === null) || (said.from === null)) {
        return 'other';
    }
    const later_ms = said.mtime_ms - said.from.mtime_ms;
    if ((said.size === said.from.size) && (Math.abs(later_ms) < SAME_DATE_MS)) {
        return 'same';
    }
    return (later_ms >= SAME_DATE_MS) ? 'newer' : 'other';
}

export default there_in;
