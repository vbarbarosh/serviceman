// The name in the Secrets library of the token that reads a repository on GitHub: github-you.games.
// It is made of the repository's, so the config names no secret and two apps taken from one
// repository share its token. GitHub tells no names apart by their case.
//
//     given   the repository, {owner, repo} (github_address_parse)
function github_token_name(given)
{
    return `github-${given.owner}.${given.repo}`.toLowerCase();
}

module.exports = github_token_name;
