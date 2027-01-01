// Whether a control token sees every remote a service may run on: with one of them out of its
// sight, what it does to the service there it would do unseen. The owner, undefined, sees all; a
// `#tag`, which may be any remote tomorrow, only a token of every remote sees.
function token_sees_service(token, service)
{
    if ((token === undefined) || token.remotes.includes('*')) {
        return true;
    }
    return ((service.remotes === undefined) ? [] : service.remotes).every(v => token.remotes.includes(v));
}

module.exports = token_sees_service;
