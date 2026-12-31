// The fence a token's terminals are opened in, as its machine's agent takes it (agent_term_start):
// they see the token's folders and the programs of the machine, and nothing else of it. Null for
// those in none: the owner's, who comes with no token here, and a token's with the terminals right.
function token_fence(token)
{
    if ((token === undefined) || (token === null) || token.rights.includes('terminals')) {
        return null;
    }
    return {token: token.id, folders: token.folders, internet: Array.isArray(token.fence_with) && token.fence_with.includes('internet')};
}

module.exports = token_fence;
