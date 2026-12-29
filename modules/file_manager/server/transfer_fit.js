// Of the room a disk has, how much the copies take at most: one filled to its last byte stops
// whatever else writes there. An upload leaves as much (files_that_fit, file_manager.js)
const ROOM_SHARE = 0.99;

// What of some copies fits in the room there is where they go, file by file in the order they go: one
// too big is passed over, and those after it that fit go. A file written over gives its room back,
// once the new one is in. A disk gives out whole blocks: 20,000 files of 100 bytes are 2 MB by their
// sizes, and take 80.
//
//     items   copies of the queue (transfer_queue), weighed
//     room    {bytes_free, inodes_free}, inodes_free null where the disk counts none; a file and a
//             folder are one each
//     block   how many bytes a block of that disk is; a folder takes one
//     there   (item, file) -> the size of the file that stands where this one goes, null for none
//
//     {bytes, files, fit_bytes, fit_files, left}    bytes, how much room all of it needs, less what
//                                it gives back; left, a Set of the files that do not fit
function transfer_fit(items, room, block, there)
{
    const out = {bytes: 0, files: 0, fit_bytes: 0, fit_files: 0, left: new Set()};

    // Those of all the files, and those of the files that fit
    const folders_all = new Set();
    const folders = new Set();
    let taken = 0;
    for (const item of items) {
        for (const file of files_of(item)) {
            const was = there(item, file);
            const asked = (was === null) ? folders_new(item, file, folders_all) : [];
            const fresh = (was === null) ? folders_new(item, file, folders) : [];
            const inodes = folders.size + out.fit_files + fresh.length + 1;
            const needs = blocks_of(file.size, block) + fresh.length*block;
            const back = (was === null) ? 0 : blocks_of(was, block);
            out.files++;
            out.bytes += blocks_of(file.size, block) + asked.length*block - back;
            for (const folder of asked) {
                folders_all.add(folder);
            }
            if ((taken + needs > room.bytes_free*ROOM_SHARE) || ((room.inodes_free !== null) && (was === null) && (inodes > room.inodes_free))) {
                out.left.add(file);
                continue;
            }
            for (const folder of fresh) {
                folders.add(folder);
            }
            taken += needs - back;
            out.fit_files++;
            out.fit_bytes += file.size;
        }
    }
    out.bytes = Math.max(0, out.bytes);
    return out;
}

// The files of `left` taken out of a copy, and answered with: a folder goes on without them. One with
// none of its files any more, or that is such a file itself, is left as it was, and does not go:
// null.
transfer_fit.trim = function (item, left) {
    const out = files_of(item).filter(v => left.has(v));
    if (out.length === 0) {
        return out;
    }
    if ((item.kind !== 'dir') || (out.length === item.files)) {
        return null;
    }
    for (const step of item.walk.steps.filter(v => (v.kind === 'tar'))) {
        step.files = step.files.filter(v => (left.has(v) === false));
        step.bytes = step.files.reduce((sum, v) => sum + v.size, 0);
    }
    item.walk.steps = item.walk.steps.filter(v => (((v.kind === 'file') && left.has(v.file)) || ((v.kind === 'tar') && (v.files.length === 0) && (v.dirs.length === 0))) === false);
    item.files -= out.length;
    item.size -= out.reduce((sum, v) => sum + v.size, 0);
    return out;
};

function blocks_of(size, block)
{
    return Math.ceil(size/block)*block;
}

// The files a copy brings, in the order they go: itself, or those of a folder's steps
function files_of(item)
{
    if (item.kind !== 'dir') {
        return (item.kept === 1) ? [] : [item.piece];
    }
    return item.walk.steps.flatMap(v => ((v.kind === 'tar') ? v.files : ((v.kind === 'file') ? [v.file] : [])));
}

// The folders a file of a folder's copy stands in that are not among `known` yet, from its own up to
// the copy's; none for a file by itself, which goes into one that is there. Above one that is known
// all are, so a folder of half a million files costs little more than a look for each.
function folders_new(item, file, known)
{
    const out = [];
    let folder = (item.kind === 'dir') ? `${item.id}/${file.path}` : '';
    for (;;) {
        folder = folder.slice(0, Math.max(0, folder.lastIndexOf('/')));
        if ((folder === '') || known.has(folder)) {
            return out;
        }
        out.push(folder);
    }
}

module.exports = transfer_fit;
