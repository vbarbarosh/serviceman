const asset_stamp = require('./asset_stamp');

// An import of a file, and how it begins: './', '../../', or a module's name, 'docker/'
const RE_IMPORT = /(\bfrom\s+|\bimport\s*\()(['"])((\.\/|\.\.\/\.\.\/|\w+\/)[\w./-]+\.js)\2/g;
const RE_SCRIPT = /(<script[^>]+src=")(\/[\w./-]+\.js)(")/g;

// The same text, with every address it pulls in marked by the stamp of the folder that file is in.
// `folders` names the folder by how the import begins; an import from anywhere else is left as it is.
//
// A browser is free to keep a file it was given without being told for how long, and it does:
// the control page was still running last night's form hours after the file changed, with no
// sign of it on screen. A stamped address ends that argument — the page asks for something the
// browser has never seen, so it gets what is on disk.
//
// The stamp is the folder's the file is in, never the importer's: a file has one address, whoever
// pulls it in. Under two a browser runs it twice, and what it keeps for the whole page is kept
// twice: a module opened its page in one copy of page_under.js, and the page read the other.
function asset_stamped(text, folders)
{
    const stamp_by_start = {};
    function stamp_of(start) {
        if (stamp_by_start[start] === undefined) {
            stamp_by_start[start] = asset_stamp(folders[start]);
        }
        return stamp_by_start[start];
    }
    return text
        .replace(RE_IMPORT, (all, head, quote, file, start) => (folders[start] === undefined) ? all : `${head}${quote}${file}?v=${stamp_of(start)}${quote}`)
        .replace(RE_SCRIPT, (all, head, file, tail) => `${head}${file}?v=${stamp_of('./')}${tail}`);
}

module.exports = asset_stamped;
