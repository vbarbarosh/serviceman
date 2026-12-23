// What a use of a token did, in words, without the thing it was done to: Make the folder. One
// that no words are for, a request no token has a right to, is named by the request itself.
function token_use_did(use)
{
    return (use.did === null) ? `${use.method} ${use.path}` : `${use.did[0].toUpperCase()}${use.did.slice(1)}`;
}

export default token_use_did;
