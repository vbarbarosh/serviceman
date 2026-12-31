const github_token_name = require('./github_token_name');
const log_event = require('./log_event');
const secrets_read = require('./secrets_read');
const secrets_write = require('./secrets_write');

// A token kept in the Secrets library for a repository on GitHub, in place of the one before
// (github_token_name). The library stays on this computer: no machine is sent it.
function github_token_write(app, given, token)
{
    const name = github_token_name(given);
    const kept = secrets_read(app);
    kept.global[name] = token;
    secrets_write(app, kept);
    log_event(app, 'github_token_written', {secret: name});
}

module.exports = github_token_write;
