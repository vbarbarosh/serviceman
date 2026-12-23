const path = require('path');

// Where the history of a token's uses is kept: a folder of its own under token_uses, beside the
// tokens themselves, named by the token's id, which stays when its label changes
function token_uses_dir(app, id)
{
    return path.join(app.state_dir, 'token_uses', id);
}

module.exports = token_uses_dir;
