const github_token_from_text = require('./github_token_from_text');
const github_token_name = require('./github_token_name');
const secrets_read = require('./secrets_read');

// The token kept in the Secrets library for a repository on GitHub (github_token_name), or null
// for one asked as anybody may ask
function github_token_read(app, given)
{
    return github_token_from_text(secrets_read(app).global[github_token_name(given)]);
}

module.exports = github_token_read;
