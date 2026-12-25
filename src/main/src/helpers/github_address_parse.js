// A repository as the browser shows it, one of its folders or files open there too, as git clones
// it, or its two names alone
const RE_REPOSITORY = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/|git@github\.com:)?([a-z0-9-]+)\/([a-z0-9._-]+?)(?:\.git)?(?:\/(tree|blob)\/([^?#]+?))?\/?(?:[?#].*)?$/i;

// What an address on GitHub names, or null for one that names no repository there. The page's form
// reads it with the same rules (src/main/public/github_address_parse.js).
//
//     github_address_parse('github.com/you/games/tree/main/arcade/')
//     {address: 'https://github.com/you/games/tree/main/arcade', owner: 'you', repo: 'games', words: ['main', 'arcade']}
//
//     address  the same one written one way, as the config keeps it
//     words    the branch, then the folder in it; [] for the whole repository. A branch may have a
//              / in its name, so where it ends is GitHub's to say (github_zip_fetch). A file's
//              address names the folder it is in.
function github_address_parse(text)
{
    let words;

    const found = RE_REPOSITORY.exec(String(text).trim());
    if (found === null) {
        return null;
    }
    const [, owner, repo, kind, rest] = found;
    try {
        words = ((rest === undefined) ? '' : rest).split('/').filter(v => v !== '').map(v => decodeURIComponent(v));
    }
    catch {
        return null;
    }
    if (kind === 'blob') {
        words.pop();
    }
    const under = (words.length === 0) ? '' : `/tree/${words.map(v => encodeURIComponent(v)).join('/')}`;
    return {address: `https://github.com/${owner}/${repo}${under}`, owner, repo, words};
}

module.exports = github_address_parse;
