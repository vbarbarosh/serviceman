const github_ask = require('./github_ask');

// The last commit of what an address on GitHub names: of its branch, or, where it names a folder,
// the last one that changed something in it. A question to GitHub's API for each branch the address
// may mean (github_ask): the shortest one GitHub has is taken, as github_zip_fetch takes it.
//
//     given   what the address names (github_address_parse)
//     token, signal   as github_ask takes them
//
//     {commit, title, at, address, folder}
//     commit   its 40 hex digits; title its first line, at when it was made, ISO, address its page
//     folder   the folder in the repository that the address names, arcade/snake; '' for all of it
async function github_commit_last(given, token, signal)
{
    const name = `${given.owner}/${given.repo}`;
    if (given.words.length === 0) {
        return commit_of(await github_ask(given, 'commits?per_page=1', token, signal), '');
    }
    for (let i = 1, end = given.words.length; i <= end; ++i) {
        const branch = given.words.slice(0, i).join('/');
        const folder = given.words.slice(i).join('/');
        const path = (folder === '') ? '' : `&path=${encodeURIComponent(folder)}`;
        const commits = await commits_ask(given, `commits?per_page=1&sha=${encodeURIComponent(branch)}${path}`, token, signal);
        if (commits === null) {
            continue;
        }
        if (commits.length === 0) {
            throw Object.assign(new Error(`${name} has no folder ${folder}`), {status: 404, token: false});
        }
        return commit_of(commits, folder);
    }

    // No such branch, or no such repository: asked with no branch, GitHub says which
    await github_ask(given, 'commits?per_page=1', token, signal);
    throw Object.assign(new Error(`${name} has no branch ${given.words[0]}`), {status: 404, token: false});
}

// null where GitHub has no such branch
async function commits_ask(given, what, token, signal)
{
    try {
        return await github_ask(given, what, token, signal);
    }
    catch (error) {
        if (error.status === 404) {
            return null;
        }
        throw error;
    }
}

function commit_of([item], folder)
{
    return {commit: item.sha, title: item.commit.message.split('\n')[0], at: item.commit.committer.date, address: item.html_url, folder};
}

module.exports = github_commit_last;
