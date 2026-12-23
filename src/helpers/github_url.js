const GITHUB_URL = 'https://github.com/vbarbarosh/serviceman';

// A file of the repository as GitHub shows it on main, by its path from the root; the repository
// itself with no path. A folder is `tree` there; asked for as a `blob`, GitHub leads to it.
function github_url(repo_path = '', kind = 'blob')
{
    return (repo_path === '') ? GITHUB_URL : `${GITHUB_URL}/${kind}/main/${repo_path.replace(/\/$/, '')}`;
}

module.exports = github_url;
