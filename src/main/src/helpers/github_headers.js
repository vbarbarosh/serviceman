// What every question to GitHub's API says of who asks: serviceman, and a token when there is one.
// No version of the API is named: GitHub stops answering one some years after the next is there.
//
//     token   a token of GitHub's, or null for none
function github_headers(token)
{
    const out = {accept: 'application/vnd.github+json', 'user-agent': 'serviceman'};
    if (token !== null) {
        out.authorization = `Bearer ${token}`;
    }
    return out;
}

module.exports = github_headers;
