const secrets_of_service = require('./secrets_of_service');

// Whether a program that a token puts under this name would find secrets there: those of a service
// that went stay under its name, for the owner to give it again or to take away. The owner's own call
// has no token, and may find them.
function token_finds_secrets(app, token, name)
{
    return (token !== undefined) && (Object.keys(secrets_of_service(app, {name})).length > 0);
}

module.exports = token_finds_secrets;
