const app_zip_items = require('./app_zip_items');
const files_zip_items = require('./files_zip_items');
const render_github_page = require('./render_github_page');

const RE_PAGE = /\.html?$/i;

// The zip GitHub makes of a repository (github_zip_fetch) as the files of an app: all of it, or one
// folder of it, every file as it is there. Links are left out: a repository often has one, and what
// it points at is there too. The app opens on its index.html. A repository of several pages, each in
// a folder of its own, has none at its top, and is given one (render_github_page). One with no page
// is refused: nothing here is built or run.
//
//     source   the path of the zip
//     github   {name, address, folder}: you/games, what the config keeps, and the folder taken,
//              arcade/snake, '' for all of it
//
//     as files_zip_items; the index.html it was given is not counted
async function github_zip_items(source, github)
{
    const entries = app_zip_items.entries_read(github.name, source).filter(v => v.link === false);

    // GitHub puts all of it in one folder, games-main/
    const root = (entries.length === 0) ? '' : entries[0].name.slice(0, entries[0].name.indexOf('/') + 1);
    const top = (github.folder === '') ? root : `${root}${github.folder}/`;
    const kept = entries.filter(v => v.name.startsWith(top));
    if (kept.length === 0) {
        throw new Error(`${github.name} has no folder ${github.folder}`);
    }
    const pages = pages_of(kept.filter(v => v.dir === false).map(v => v.name.slice(top.length)));
    if (pages.length === 0) {
        throw new Error(`${(github.folder === '') ? '' : `${github.folder} of `}${github.name} has no page in it: not one .html file`);
    }
    const out = await files_zip_items.items_read(github.name, kept, top);
    if (pages.includes('index.html') === false) {
        const bytes = Buffer.from(render_github_page(github, pages));
        out.items.push({path: 'index.html', mode: 0o644, mtime_s: kept[0].mtime_s, size: bytes.length, stream: () => [bytes]});
    }
    return out;
}

// The pages among the files: every .html file, but for what is under a folder with an index.html,
// which is one page, all under it its own
//
//     ['arcade/snake/index.html', 'arcade/snake/help/keys.html', 'about.html']
//     ['arcade/snake/index.html', 'about.html']
function pages_of(names)
{
    const names_known = new Set(names);
    return Array.from(new Set(names.filter(v => RE_PAGE.test(v)).map(v => page_of(v, names_known))));
}

// The page a file is of: the index.html highest above it, or beside it; itself when there is none
function page_of(name, names_known)
{
    const folders = name.split('/').slice(0, -1);
    for (let i = 0, end = folders.length; i <= end; ++i) {
        const index = folders.slice(0, i).concat(['index.html']).join('/');
        if (names_known.has(index)) {
            return index;
        }
    }
    return name;
}

module.exports = github_zip_items;
