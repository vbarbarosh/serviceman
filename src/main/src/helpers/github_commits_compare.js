const github_ask = require('./github_ask');

// How far one commit is from another on GitHub, or null when GitHub does not have the first: made on
// a computer and not pushed, or gone from there since
//
//     given   the repository (github_address_parse)
//     from    the commit that runs here; to the one on GitHub, 40 hex digits each
//     token, signal   as github_ask takes them
//
//     {newer, older}
//     newer   how many commits `to` has that `from` has not
//     older   how many commits `from` has that `to` has not: none where `to` goes on from it
async function github_commits_compare(given, from, to, token, signal)
{
    try {
        // The first page brings every file that changed between the two, the second none of them
        const {ahead_by, behind_by} = await github_ask(given, `compare/${from}...${to}?per_page=1&page=2`, token, signal);
        return {newer: ahead_by, older: behind_by};
    }
    catch (error) {
        if (error.status === 404) {
            return null;
        }
        throw error;
    }
}

module.exports = github_commits_compare;
