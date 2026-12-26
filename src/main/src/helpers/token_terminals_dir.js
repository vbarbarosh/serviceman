const path = require('path');

// Where the terminals joined with a token are recorded: a folder of its own under
// token_terminals, beside token_uses, named by the token's id. In it, for each terminal joined,
// `<use>.<time>.cast.gz`, a part of its recording begun at that time (terminal_cast_begin), and
// commands.log, the lines entered in all of them (token_line_add).
function token_terminals_dir(app, id)
{
    return path.join(app.state_dir, 'token_terminals', id);
}

token_terminals_dir.RE_PART = /^(\d{8}_\d{6}_\d{3}_[0-9a-z]{4})\.(\d{8}_\d{6}_\d{3})\.cast\.gz$/;

module.exports = token_terminals_dir;
